import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { examForm, getExamItem } from "@pylab/curriculum";
import {
  adminAuditRepository,
  codeSubmissionRepository,
  type Db,
  examRepository,
  profileRepository,
  schema,
} from "@pylab/db";
import { EXAM_RULES_VERSION, RUBRIC_CRITERIA } from "@pylab/exam";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ASSESSMENT_LEASE_MS,
  ASSESSMENT_RETRY_MS,
  ASSESSOR_TIMEOUT_MS,
  answerExam,
  assessFinalProject,
  type ExamAnswer,
  getExamAssessment,
  getExamOutcome,
  getExamStatus,
  getExamView,
  getTraining,
  memoryAnalytics,
  NotAllowedError,
  nextRubricAsk,
  type RubricAssessor,
  type RubricAssessorCall,
  reassessExam,
  setAnalyticsAdapter,
} from "../src/index.ts";

/**
 * #166, the final project as the exam's fourth part, with a P4 exam made for the test (no P4 exam is written yet,
 * #167): the P1 exam's items, three exercises to write as P4 asks, and a project of its own whose tests run in the
 * local sandbox. The assessor is a fake.
 */
const PROJECT_ID = "ex-p4-901";
vi.mock("@pylab/curriculum", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@pylab/curriculum")>();
  const project = {
    id: "ex-p4-901",
    band: "P4",
    objective: actual.EXAM_ITEMS[0]?.objective ?? "P1.VAR.1",
    kind: "code_exercise",
    title: { en: "Totals", it: "Totali" },
    prompt: { en: "Read numbers and print their total.", it: "Leggi dei numeri e stampa il totale." },
    starter: "import sys\n",
    solution: "import sys\nprint(sum(int(part) for part in sys.stdin.read().split()))",
    tests: [
      { name: "shown", stdin: "1 2 3", stdout: "6" },
      { name: "hidden", stdin: "10", stdout: "10", hidden: true },
      { name: "hidden_empty", stdin: "", stdout: "0", hidden: true },
    ],
  };
  return {
    ...actual,
    hasExam: (band: string) => band === "P4" || actual.hasExam(band as never),
    examForm: (band: string, version: number) => {
      if (band !== "P4") return actual.examForm(band as never, version);
      const p1 = actual.examForm("P1", version);
      if (!p1) return undefined;
      return {
        band: "P4",
        version,
        items: { ...p1.items, write_code: p1.items.write_code.slice(0, 3) },
        project: "ex-p4-901",
      };
    },
    getExamItem: (id: string) => (id === "ex-p4-901" ? project : actual.getExamItem(id)),
  };
});

const anna = { userId: "user-a" };
const admin = { userId: "admin-1", role: "admin" };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified, role) values
    ('user-a', 'Anna', 'anna@a.test', true, null), ('admin-1', 'Ada', 'ada@a.test', true, 'admin')`);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

const runner = createServerRunner({ client: localProcessClient() });
let logged: { error: string[]; warn: string[] };
const log = {
  error: (message: string) => void logged.error.push(message),
  warn: (message: string) => void logged.warn.push(message),
};

beforeEach(() => {
  logged = { error: [], warn: [] };
  setAnalyticsAdapter(memoryAnalytics());
});
afterEach(() => setAnalyticsAdapter(undefined));

const GOOD = [
  "import sys",
  "",
  "",
  "def total(values: list[int]) -> int:",
  "    return sum(values)",
  "",
  "",
  "print(total([int(part) for part in sys.stdin.read().split()]))",
].join("\n");

function draft(unmet: readonly string[] = []) {
  return {
    criteria: RUBRIC_CRITERIA.map((criterion) => ({
      criterion,
      met: !unmet.includes(criterion),
      line: 4,
      function: "total",
      note: unmet.includes(criterion) ? "Split the reading from the sum." : "Short and clear.",
    })),
  };
}
const MET = draft();
const NOT_MET = draft(["single_purpose_functions", "no_repetition"]);
const REFUSED = { criteria: draft().criteria.map((c) => ({ ...c, note: "The code is correct." })) };

function fakeAssessor(answers: readonly unknown[], during?: (call: RubricAssessorCall) => Promise<void>) {
  const calls: RubricAssessorCall[] = [];
  const assessor: RubricAssessor = async (call) => {
    calls.push(call);
    await during?.(call);
    const answer = answers[calls.length - 1];
    if (answer === undefined || answer instanceof Error) throw answer ?? new Error("no more answers");
    return answer;
  };
  return { assessor, calls };
}

function answerTo(attemptId: string, itemId: string, right: boolean, projectCode = GOOD): ExamAnswer {
  const item = getExamItem(itemId);
  if (!item) throw new Error(itemId);
  if ("answer" in item)
    return { attemptId, itemId, kind: "choice", choice: right ? item.answer : (item.answer + 1) % 4 };
  if (itemId === PROJECT_ID) return { attemptId, itemId, kind: "code", code: right ? projectCode : "import sys\n" };
  const start = item.kind === "fix_bug" ? item.code : item.kind === "code_exercise" ? item.starter : "";
  return { attemptId, itemId, kind: "code", code: right ? item.solution : start };
}

/** Starts a P4 attempt and answers it in the exam's order, the project last; `project: false` hands in its start. */
async function sit(db: Db, options: { project?: boolean; carried?: ("read_code" | "concepts" | "debug")[] } = {}) {
  const { attempt } = await examRepository.start(db, anna.userId, {
    band: "P4",
    version: 1,
    rulesVersion: EXAM_RULES_VERSION,
    carried: options.carried ?? [],
  });
  const seen: { part: number; project: boolean; partsAsked: readonly number[] }[] = [];
  let last: Awaited<ReturnType<typeof answerExam>> = { done: false };
  for (;;) {
    const view = await getExamView(anna, { db });
    if (view.kind !== "item") break;
    seen.push({ part: view.part, project: view.project, partsAsked: view.partsAsked });
    const right = view.item.id !== PROJECT_ID || options.project !== false;
    last = await answerExam(anna, answerTo(attempt.id, view.item.id, right), { db, runner, log });
    if (last.done) break;
  }
  return { attemptId: attempt.id, last, seen };
}

describe("the final project, the fourth part of the P4–P5 exam (#166)", () => {
  it("lists the project as part 4 in E1, after debugging, and asks it last as one item", async () => {
    const db = await database();
    const { attempt } = await examRepository.start(db, anna.userId, {
      band: "P4",
      version: 1,
      rulesVersion: EXAM_RULES_VERSION,
      carried: [],
    });
    const status = await getExamStatus(anna, { db });
    if (status.kind !== "in_progress") throw new Error(status.kind);
    expect(status.intro.parts.map((part) => [part.part, part.items, part.minutes, part.needed])).toEqual([
      [1, 12, 15, 0.65],
      [2, 3, 30, 2],
      [3, 2, 10, 2],
      [4, 1, 40, 4],
    ]);
    expect(status.intro.minutes).toBe(95);
    expect(status.intro.project).toEqual({ exercises: { required: 2, of: 3 }, rubric: { required: 4, criteria: 5 } });
    await examRepository.finish(db, anna.userId, attempt.id, { promoted: false, passedNow: [], verdict: {} });

    const { seen, last } = await sit(db);
    expect(last).toEqual({ done: true, assessing: true });
    expect(seen.filter((entry) => entry.project).map((entry) => entry.part)).toEqual([4]);
    expect(seen.at(-1)).toEqual({ part: 4, project: true, partsAsked: [1, 2, 3, 4] });
    expect(seen.slice(0, -1).every((entry) => !entry.project)).toBe(true);
  }, 120_000);

  it("leaves the project out with writing code carried, and never asks it in P1", async () => {
    const db = await database();
    await examRepository.start(db, anna.userId, {
      band: "P4",
      version: 1,
      rulesVersion: EXAM_RULES_VERSION,
      carried: ["write_code"],
    });
    const status = await getExamStatus(anna, { db });
    if (status.kind !== "in_progress") throw new Error(status.kind);
    expect(status.intro.parts.map((part) => part.part)).toEqual([1, 3]);
    expect(status.intro.project).toBeNull();

    const p1 = await database();
    await examRepository.start(p1, anna.userId, {
      band: "P1",
      version: 1,
      rulesVersion: EXAM_RULES_VERSION,
      carried: [],
    });
    const p1Status = await getExamStatus(anna, { db: p1 });
    if (p1Status.kind !== "in_progress") throw new Error(p1Status.kind);
    expect(p1Status.intro.parts.map((part) => part.part)).toEqual([1, 2, 3]);
    expect(p1Status.intro.project).toBeNull();
  }, 60_000);

  it("shows the assessment in progress after the hand-in, with the project's tests, and never a verdict", async () => {
    const db = await database();
    const { attemptId } = await sit(db, { carried: ["read_code", "concepts", "debug"] });
    const view = await getExamView(anna, { db });
    expect(view).toMatchObject({
      kind: "assessing",
      assessment: { attemptId, band: "P4", tests: { passed: 3, total: 3 }, state: "idle", retryAt: null },
    });
    expect(await getExamOutcome(anna, { db })).toBeNull();
  }, 60_000);

  it("asks the assessor under a lease: one grading at a time, and the page sees it running", async () => {
    const db = await database();
    const { attemptId } = await sit(db, { carried: ["read_code", "concepts", "debug"] });
    const second = fakeAssessor([MET, MET]);
    const states: string[] = [];
    const first = fakeAssessor([MET, MET], async () => {
      states.push((await getExamAssessment(anna, { db }))?.state ?? "none");
      // A second tab (or the page's retry) while this grading asks: it leaves the asking to this one.
      expect(await assessFinalProject(anna, {}, { db, assessor: second.assessor, log })).toBe("assessing");
      expect(await nextRubricAsk(anna, { attemptId, lang: "en" }, { db, log })).toEqual({ kind: "busy" });
    });
    expect(await assessFinalProject(anna, {}, { db, assessor: first.assessor, log })).toBe("finished");
    expect(states).toEqual(["running", "running"]);
    expect(first.calls.map((call) => [call.run, call.try, call.userId])).toEqual([
      [1, 1, anna.userId],
      [2, 1, anna.userId],
    ]);
    expect(second.calls).toEqual([]);
    expect(await getExamAssessment(anna, { db })).toBeNull();
  }, 60_000);

  it("starts no assessor call that could not end before the request's deadline", async () => {
    const db = await database();
    await sit(db, { carried: ["read_code", "concepts", "debug"] });
    const now = new Date();
    const steady = fakeAssessor([MET, MET]);
    const deadline = new Date(now.getTime() + ASSESSOR_TIMEOUT_MS - 1);
    expect(await assessFinalProject(anna, {}, { db, assessor: steady.assessor, log, now, deadline })).toBe("assessing");
    expect(steady.calls).toEqual([]);
    // Nothing holds the attempt: the page starts the rest in a new request.
    expect((await getExamAssessment(anna, { db, now }))?.state).toBe("idle");
    expect(await assessFinalProject(anna, {}, { db, assessor: steady.assessor, log, now })).toBe("finished");
    expect(steady.calls).toHaveLength(2);
  }, 60_000);

  it("reviews the code behind the recorded answer, not another tab's hand-in that lost", async () => {
    const db = await database();
    await sit(db, { carried: ["read_code", "concepts", "debug"] });
    // A second tab's hand-in of the same project, stored after the answer that counts (it failed its tests).
    await codeSubmissionRepository.record(db, anna.userId, {
      itemId: "ex-p4-901",
      context: "exam",
      runner: "server",
      code: "print('other tab')",
      results: [{ name: "t1", passed: false }],
      durationMs: 1,
      errorKind: null,
    });
    const steady = fakeAssessor([MET, MET]);
    expect(await assessFinalProject(anna, {}, { db, assessor: steady.assessor, log })).toBe("finished");
    expect(steady.calls[0]?.message).not.toContain("other tab");
  }, 60_000);

  it("lets another grading take over a lease past its end (a grading that died)", async () => {
    const db = await database();
    const { attemptId } = await sit(db, { carried: ["read_code", "concepts", "debug"] });
    const now = new Date();
    await examRepository.claimAssessment(db, anna.userId, attemptId, new Date(now.getTime() + 60_000), now);
    const steady = fakeAssessor([MET, MET]);
    expect(await assessFinalProject(anna, {}, { db, assessor: steady.assessor, log, now })).toBe("assessing");
    expect(steady.calls).toEqual([]);
    const later = new Date(now.getTime() + ASSESSMENT_LEASE_MS);
    expect(await assessFinalProject(anna, {}, { db, assessor: steady.assessor, log, now: later })).toBe("finished");
    expect(steady.calls).toHaveLength(2);
  }, 60_000);

  it("says the review did not answer and when it is asked again, then gets stuck after a second failure", async () => {
    const db = await database();
    await sit(db, { carried: ["read_code", "concepts", "debug"] });
    const flaky = fakeAssessor([new Error("overloaded"), new Error("overloaded")]);
    expect(await assessFinalProject(anna, {}, { db, assessor: flaky.assessor, log })).toBe("assessing");
    const unanswered = await getExamAssessment(anna, { db });
    expect(unanswered?.state).toBe("unanswered");
    const [row] = await examRepository.rubricRuns(db, anna.userId, unanswered?.attemptId ?? "");
    expect(unanswered?.retryAt?.getTime()).toBe((row?.createdAt.getTime() ?? 0) + ASSESSMENT_RETRY_MS);

    expect(await assessFinalProject(anna, {}, { db, assessor: flaky.assessor, log })).toBe("assessing");
    expect((await getExamAssessment(anna, { db }))?.state).toBe("stuck");
    expect(logged.error.join()).toContain("did not answer");
    expect(await getExamOutcome(anna, { db })).toBeNull();
  }, 60_000);

  it("lets an admin resume a stuck assessment: the refused tries go, the run is asked again, the action recorded", async () => {
    const db = await database();
    const { attemptId } = await sit(db, { carried: ["read_code", "concepts", "debug"] });
    const refusing = fakeAssessor([REFUSED, REFUSED]);
    await assessFinalProject(anna, {}, { db, assessor: refusing.assessor, log });
    expect((await getExamAssessment(anna, { db }))?.state).toBe("stuck");

    await expect(reassessExam({ userId: "user-a", role: null }, anna, { db, log })).rejects.toBeInstanceOf(
      NotAllowedError,
    );
    expect(await reassessExam(admin, anna, { db, log })).toEqual({ outcome: "resumed", attemptId });
    expect(await examRepository.rubricRuns(db, anna.userId, attemptId)).toEqual([]);
    const [entry] = await adminAuditRepository.recent(db, 1);
    expect(entry).toMatchObject({
      action: "exam-reassess",
      actor: { id: "admin-1" },
      target: { id: "user-a" },
      detail: { attempt: attemptId, run: 1, removed: 2, problems: "verdict_talk" },
    });
    expect((await getExamAssessment(anna, { db }))?.state).toBe("idle");

    const steady = fakeAssessor([NOT_MET, NOT_MET]);
    expect(await assessFinalProject(anna, {}, { db, assessor: steady.assessor, log })).toBe("finished");
    // Nothing being assessed any more: nothing to resume.
    expect(await reassessExam(admin, anna, { db, log })).toEqual({ outcome: "none" });
  }, 60_000);

  it("leaves an assessment a grading is asking for right now alone", async () => {
    const db = await database();
    const { attemptId } = await sit(db, { carried: ["read_code", "concepts", "debug"] });
    const now = new Date();
    await examRepository.claimAssessment(db, anna.userId, attemptId, new Date(now.getTime() + 60_000), now);
    expect(await reassessExam(admin, anna, { db, log, now })).toEqual({ outcome: "running", attemptId });
  }, 60_000);

  it("gives E3 the project's tests and the criteria met in the run that decided", async () => {
    const db = await database();
    await sit(db, { carried: ["read_code", "concepts", "debug"] });
    await assessFinalProject(anna, {}, { db, assessor: fakeAssessor([MET, MET]).assessor, log });
    const outcome = await getExamOutcome(anna, { db });
    expect(outcome?.promoted).toBe(true);
    expect(outcome?.parts.map((part) => part.part)).toEqual([1, 2, 3]);
    expect(outcome?.project).toMatchObject({
      testsPassed: true,
      tests: { passed: 3, total: 3 },
      rubric: "met",
      criteria: { met: 5, total: 5, required: 4 },
    });
  }, 60_000);

  it("fails writing code on the project's tests without asking the assessor, and trains the project's objective", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { overallBand: "P4", currentPath: "P4_P5" });
    const { last } = await sit(db, { project: false, carried: ["read_code", "concepts", "debug"] });
    expect(last).toEqual({ done: true });
    const outcome = await getExamOutcome(anna, { db });
    expect(outcome).toMatchObject({
      promoted: false,
      project: { testsPassed: false, tests: { passed: 0, total: 3 }, rubric: null, criteria: null },
    });
    const training = await getTraining(anna, { db });
    expect(training?.missed.map((objective) => objective.id)).toContain(getExamItem(PROJECT_ID)?.objective);
  }, 60_000);

  it("fails writing code on the rubric, with what to improve and the criteria needed", async () => {
    const db = await database();
    await sit(db, { carried: ["read_code", "concepts", "debug"] });
    await assessFinalProject(anna, {}, { db, assessor: fakeAssessor([NOT_MET, NOT_MET]).assessor, log });
    const outcome = await getExamOutcome(anna, { db });
    expect(outcome?.promoted).toBe(false);
    expect(outcome?.parts.find((part) => part.part === 2)).toMatchObject({ passed: false, score: 3, of: 3 });
    expect(outcome?.project).toMatchObject({ rubric: "not_met", criteria: { met: 3, total: 5, required: 4 } });
    expect(outcome?.project?.improve.map((note) => note.criterion)).toEqual([
      "single_purpose_functions",
      "no_repetition",
    ]);
    expect(examForm("P4", 1)?.project).toBe(PROJECT_ID);
  }, 60_000);
});
