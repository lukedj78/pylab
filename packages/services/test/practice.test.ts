import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { codeSubmissionRepository, type Db, itemAnswerRepository, schema } from "@pylab/db";
import type { RunRequest, RunResult, SandboxRunner } from "@pylab/sandbox";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  advanceLesson,
  answerClosedItem,
  checkPracticeCode,
  clientItem,
  DailyLimitError,
  getExamEvidence,
  getLessonDone,
  getLessonView,
  getTodayOverview,
  memoryAnalytics,
  PracticeError,
  runOnServer,
  setAnalyticsAdapter,
  startPath,
} from "../src/index.ts";
import { fake, seedFakeContent } from "./support.ts";

const { getItem } = fake;

const anna = { userId: "user-a" };
const bruno = { userId: "user-b" };
const quiet = { error: () => {}, warn: () => {} };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values
    ('user-a', 'Anna', 'anna@a.test', true), ('user-b', 'Bruno', 'bruno@b.test', true)`);
  await seedFakeContent(owner);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

const python = createServerRunner({ client: localProcessClient() });

/** A runner that records what it was asked and answers with the local python. */
function spyRunner(): SandboxRunner & { requests: RunRequest[] } {
  const requests: RunRequest[] = [];
  return {
    kind: "local",
    requests,
    async run(request) {
      requests.push(request);
      return python.run(request);
    },
    async dispose() {},
  };
}

function solutionOf(itemId: string): string {
  const item = getItem(itemId);
  if (!item || !("solution" in item)) throw new Error(`${itemId} has no solution`);
  return item.solution;
}

let events: ReturnType<typeof memoryAnalytics>;
beforeEach(() => {
  events = memoryAnalytics();
  setAnalyticsAdapter(events);
});
afterEach(() => setAnalyticsAdapter(undefined));

describe("what the browser may see", () => {
  it("never a key, a solution or a hidden test", () => {
    for (const id of ["mc-p1-01", "out-p1-01", "ex-p1-01", "bug-p1-01", "fill-p1-01"]) {
      const item = getItem(id);
      if (!item) throw new Error(id);
      const client = JSON.stringify(clientItem(item));
      expect(client).not.toMatch(/"answer"|"solution"|"rationale"|"hidden":/);
      if ("solution" in item && item.solution !== ("starter" in item ? item.starter : "")) {
        expect(client).not.toContain(JSON.stringify(item.solution).slice(1, -1));
      }
    }
    const withHidden = ["ex", "bug", "fill"]
      .flatMap((p) => Array.from({ length: 30 }, (_, i) => getItem(`${p}-p1-${String(i + 1).padStart(2, "0")}`)))
      .find((item) => item && "tests" in item && item.tests.some((t) => "hidden" in t && t.hidden));
    if (!withHidden || !("tests" in withHidden)) throw new Error("no item with hidden tests");
    const client = clientItem(withHidden);
    if (!("tests" in client)) throw new Error("not code");
    expect(client.hiddenTests).toBeGreaterThan(0);
    for (const hidden of withHidden.tests.filter((t) => "hidden" in t && t.hidden)) {
      expect(JSON.stringify(client)).not.toContain(hidden.name);
    }
  });
});

describe("today", () => {
  it("first access: no path, an empty week; Parto da P1 sets the path once", async () => {
    const db = await database();
    const empty = await getTodayOverview(anna, { db });
    expect(empty).toMatchObject({ path: null, next: null, streakWeeks: 0, reviewCards: 0, lastResult: null });
    expect(await startPath(anna, "P1_P2", { db })).toBe("P1_P2");
    expect(await startPath(anna, "P2_P3", { db })).toBe("P1_P2");
    const started = await getTodayOverview(anna, { db });
    expect(started.next).toMatchObject({ kind: "lesson", resumeStep: 0, started: false });
  });

  it("a learner who only took the placement test has no practice days", async () => {
    const db = await database();
    await itemAnswerRepository.record(db, anna.userId, {
      itemId: "mc-p1-01",
      context: "placement",
      choice: 0,
      correct: true,
    });
    const today = await getTodayOverview(anna, { db, now: new Date() });
    expect(today.week.practisedDays).toBe(0);
    expect(today.streakWeeks).toBe(0);
  });

  it("after a lesson: the next one, the practised day, the last result", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    const now = new Date("2026-12-14T10:00:00Z");
    await advanceLesson(anna, "p1-m1-l1", 1, { db, now });
    await answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId: "out-p1-01", choice: 1 }, { db });
    await advanceLesson(anna, "p1-m1-l1", 2, { db, now });
    const run = { results: [{ name: "prints_the_number", passed: true }], errorKind: null };
    await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: run },
      { db, runner: spyRunner() },
    );
    await advanceLesson(anna, "p1-m1-l1", 3, { db, now });
    await answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId: "mc-p1-01", choice: 0 }, { db });
    await advanceLesson(anna, "p1-m1-l1", 4, { db, now });
    const fix = { results: [{ name: "prints_message", passed: true }], errorKind: null };
    await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "bug-p1-01", code: solutionOf("bug-p1-01"), browser: fix },
      { db, runner: spyRunner() },
    );
    expect(await advanceLesson(anna, "p1-m1-l1", 5, { db, now })).toMatchObject({ step: 4, completed: true });

    const today = await getTodayOverview(anna, { db, now: new Date() });
    expect(today.completed).toEqual(["p1-m1-l1"]);
    expect(today.next?.kind === "lesson" && today.next.place.step.id).toBe("p1-m1-l2");
    expect(today.week.practisedDays).toBeGreaterThanOrEqual(1);
    expect(today.lastResult).toEqual({ lessonId: "p1-m1-l1", firstTry: 3, solved: 3, total: 4 });
    expect((await getTodayOverview(bruno, { db })).completed).toEqual([]);
  });
});

describe("the end of a lesson", () => {
  async function finishFirstLesson(db: Db, now: Date) {
    await startPath(anna, "P1_P2", { db });
    const red = { results: [{ name: "prints_the_number", passed: false }], errorKind: "assertion" as const };
    const green = { results: [{ name: "prints_the_number", passed: true }], errorKind: null };
    await advanceLesson(anna, "p1-m1-l1", 1, { db, now });
    await answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId: "out-p1-01", choice: 0 }, { db });
    await advanceLesson(anna, "p1-m1-l1", 2, { db, now });
    await checkPracticeCode(anna, { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "print(1)", browser: red }, { db });
    await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: green },
      { db, runner: spyRunner() },
    );
    await advanceLesson(anna, "p1-m1-l1", 3, { db, now });
    await answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId: "mc-p1-01", choice: 0 }, { db });
    await advanceLesson(anna, "p1-m1-l1", 4, { db, now });
    const fix = { results: [{ name: "prints_message", passed: true }], errorKind: null };
    await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "bug-p1-01", code: solutionOf("bug-p1-01"), browser: fix },
      { db, runner: spyRunner() },
    );
    return advanceLesson(anna, "p1-m1-l1", 5, { db, now });
  }

  it("fires session_completed once, as the activation when it is the first, and not again on a second visit", async () => {
    const db = await database();
    // Answers are stamped with the real clock: the lesson is finished on that same day.
    const now = new Date();
    await finishFirstLesson(db, now);
    await advanceLesson(anna, "p1-m1-l1", 5, { db, now: new Date(now.getTime() + 60_000) });
    const sessions = events.events.filter((e) => e.event === "session_completed");
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.properties).toMatchObject({ sessionId: "p1-m1-l1", first: true });
  });

  it("sums the lesson up: the numbers, the one thing to remember, today's mistake, the module and the week", async () => {
    const db = await database();
    // Answers are stamped with the real clock: the lesson is finished on that same day.
    const now = new Date();
    expect(await getLessonDone(anna, "p1-m1-l1", { db, now })).toBeNull();
    await finishFirstLesson(db, now);
    const done = await getLessonDone(anna, "p1-m1-l1", { db, now });
    expect(done).toMatchObject({
      exercises: { solved: 2, total: 4 },
      helpsUsed: 0,
      moduleProgress: { done: 1 },
      week: { practisedDays: 1 },
    });
    expect(done?.remember.en).toBeTruthy();
    expect(done?.mistake).toEqual({ itemId: "ex-p1-01", before: "print(1)", after: solutionOf("ex-p1-01") });
    expect(done?.next.kind === "lesson" && done.next.place.step.id).toBe("p1-m1-l2");
    expect(await getLessonDone(bruno, "p1-m1-l1", { db, now })).toBeNull();
    expect(await getLessonDone(anna, "p1-m1-project", { db, now })).toBeNull();
  });
});

describe("the lesson flow", () => {
  it("serves the lesson with its pages and resumes where the learner was", async () => {
    const db = await database();
    const view = await getLessonView(anna, "p1-m1-l1", { db });
    expect(view.pages.map((p) => p.kind)).toEqual(["concept", "item", "item", "item", "item"]);
    expect(view.concept.example?.code).toContain("print");
    expect(view.progress).toMatchObject({ step: 0, completed: false, resolved: [] });
    const project = await getLessonView(anna, "p1-m1-project", { db });
    expect(project).toMatchObject({ project: true, concept: { example: null } });
    await expect(getLessonView(anna, "p9-m1-l1", { db })).rejects.toBeInstanceOf(PracticeError);
  });

  it("opens the next page only once the current item is done; going back is free", async () => {
    const db = await database();
    await expect(advanceLesson(anna, "p1-m1-l1", 2, { db })).rejects.toMatchObject({ code: "not_reachable" });
    expect(await advanceLesson(anna, "p1-m1-l1", 1, { db })).toMatchObject({ step: 1, completed: false });
    await expect(advanceLesson(anna, "p1-m1-l1", 2, { db })).rejects.toMatchObject({ code: "not_reachable" });
    const wrong = await answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId: "out-p1-01", choice: 3 }, { db });
    expect(wrong).toMatchObject({ correct: false, answer: 1 });
    expect(wrong.rationale.it.length).toBeGreaterThan(0);
    expect(await advanceLesson(anna, "p1-m1-l1", 2, { db })).toMatchObject({ step: 2, completed: false });
    expect(await advanceLesson(anna, "p1-m1-l1", 0, { db })).toMatchObject({ step: 0, completed: false });
    await expect(advanceLesson(anna, "p1-m1-l1", 9, { db })).rejects.toMatchObject({ code: "bad_request" });
    expect(await advanceLesson(bruno, "p1-m1-l1", 0, { db })).toMatchObject({ step: 0, completed: false });
    expect(events.events.map((e) => e.event)).toEqual(["exercise_submitted"]);
    expect(events.events[0]?.properties).toMatchObject({ itemId: "out-p1-01", passed: false, context: "practice" });
  });

  it("refuses answers to items outside the lesson, to code items and out of range", async () => {
    const db = await database();
    await expect(
      answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId: "mc-p1-04", choice: 0 }, { db }),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId: "ex-p1-01", choice: 0 }, { db }),
    ).rejects.toMatchObject({ code: "bad_request" });
    await expect(
      answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId: "mc-p1-01", choice: 7 }, { db }),
    ).rejects.toMatchObject({ code: "bad_request" });
  });
});

describe("checking code", () => {
  it("a failed visible test decides in the browser, without the server", async () => {
    const db = await database();
    const runner = spyRunner();
    const browser = { results: [{ name: "prints_the_number", passed: false }], errorKind: null, durationMs: 12 };
    const out = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "print(1)", browser },
      { db, runner },
    );
    expect(out).toMatchObject({ passed: false, runner: "browser", passedCount: 0, total: 1 });
    expect(runner.requests).toHaveLength(0);
    const [row] = await codeSubmissionRepository.listRecent(db, anna.userId);
    expect(row).toMatchObject({ passed: false, runner: "browser", durationMs: 12 });
  });

  it("every visible test green in the browser is only a preview: the server runs all tests and decides", async () => {
    const db = await database();
    const runner = spyRunner();
    const green = { results: [{ name: "prints_the_number", passed: true }], errorKind: null, durationMs: 9 };
    // ex-p1-01 has no hidden tests: until now the browser alone decided it.
    const right = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: green },
      { db, runner, log: quiet },
    );
    expect(runner.requests).toHaveLength(1);
    expect(right).toMatchObject({ passed: true, runner: "server" });
    const [row] = await codeSubmissionRepository.listRecent(db, anna.userId);
    expect(row).toMatchObject({ passed: true, runner: "server" });
  }, 60_000);

  it("a forged report of all-visible-passed on a wrong program is never recorded as passed", async () => {
    const db = await database();
    const runner = spyRunner();
    const forged = { results: [{ name: "prints_the_number", passed: true }], errorKind: null };
    const out = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "print('nope')", browser: forged },
      { db, runner, log: quiet },
    );
    expect(runner.requests).toHaveLength(1);
    expect(out).toMatchObject({ passed: false, runner: "server" });
    const rows = await codeSubmissionRepository.listRecent(db, anna.userId);
    expect(rows.some((row) => row.passed)).toBe(false);
    expect((await getLessonView(anna, "p1-m1-l1", { db })).progress.resolved).not.toContain("ex-p1-01");
  }, 60_000);

  it("a browser run can never be stored as a pass, whatever the caller says", async () => {
    const db = await database();
    const row = await codeSubmissionRepository.record(db, anna.userId, {
      itemId: "ex-p1-01",
      context: "practice",
      runner: "browser",
      code: "x",
      results: [{ name: "prints_the_number", passed: true }],
    });
    expect(row).toMatchObject({ passed: false, runner: "browser", testsPassed: 1, testsTotal: 1 });
  });

  it("the daily server-run cap stops a preview that passed, with the limit and no false result", async () => {
    const db = await database();
    const runner = spyRunner();
    const env = { AI_DAILY_LIMIT_SERVER_RUN: "1" };
    const green = { results: [{ name: "prints_the_number", passed: true }], errorKind: null };
    const input = { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: green };
    await checkPracticeCode(anna, input, { db, runner, env, log: quiet });
    await expect(checkPracticeCode(anna, input, { db, runner, env, log: quiet })).rejects.toBeInstanceOf(
      DailyLimitError,
    );
    expect(runner.requests).toHaveLength(1);
    expect(await codeSubmissionRepository.listRecent(db, anna.userId)).toHaveLength(1);
  }, 60_000);

  it("a browser error fails every test", async () => {
    const db = await database();
    const browser = { results: [{ name: "prints_the_number", passed: true }], errorKind: "SyntaxError" };
    const out = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "print(", browser },
      { db, runner: spyRunner() },
    );
    expect(out.passed).toBe(false);
    expect(out.tests.every((t) => !t.passed)).toBe(true);
  });

  it("with hidden tests the server decides, and never names them", async () => {
    const db = await database();
    const item = ["ex", "bug", "fill"]
      .flatMap((p) => Array.from({ length: 30 }, (_, i) => getItem(`${p}-p1-${String(i + 1).padStart(2, "0")}`)))
      .find((candidate) => candidate && "tests" in candidate && candidate.tests.some((t) => "hidden" in t && t.hidden));
    if (!item || !("solution" in item)) throw new Error("no item with hidden tests");
    const lessonId = (await import("@pylab/paths"))
      .pathSteps(fake, "P1_P2")
      .find((step) =>
        "practice" in step ? [...step.practice, ...step.check].includes(item.id) : step.item === item.id,
      )?.id;
    if (!lessonId) throw new Error("item not on the path");
    const runner = spyRunner();
    const visible = item.tests.filter((t) => !("hidden" in t && t.hidden)).map((t) => ({ name: t.name, passed: true }));
    const out = await checkPracticeCode(
      anna,
      { lessonId, itemId: item.id, code: item.solution, browser: { results: visible, errorKind: null } },
      { db, runner, log: quiet },
    );
    expect(runner.requests).toHaveLength(1);
    expect(runner.requests[0]?.cases).toHaveLength(item.tests.length);
    expect(out).toMatchObject({ passed: true, runner: "server" });
    expect(out.tests.filter((t) => t.hidden).every((t) => t.name === "hidden")).toBe(true);
    expect(out.server?.stdout).toBe("");
    const wrong = await checkPracticeCode(
      anna,
      { lessonId, itemId: item.id, code: "print('nope')", browser: null },
      { db, runner, log: quiet },
    );
    expect(wrong.passed).toBe(false);
  }, 60_000);

  it("a program that prints the right output without the required constructs does not pass, and says why", async () => {
    const db = await database();
    const runner = spyRunner();
    // ex-p1-05 requires a loop: a bare print gives the same output without one.
    const bare = "print(12)";
    const visible = [{ name: "prints_the_number", passed: true }];
    const where = { lessonId: "p1-m2-l2", itemId: "ex-p1-05" };
    const server = await checkPracticeCode(
      anna,
      { ...where, code: bare, browser: { results: visible, errorKind: null } },
      { db, runner, log: quiet },
    );
    expect(runner.requests[0]?.requires).toEqual(["for"]);
    expect(server).toMatchObject({ passed: false, runner: "server", passedCount: 1, total: 1 });
    expect(server.missing).toEqual(["for"]);
    expect(server.server?.missing).toEqual(["for"]);

    // The browser found it first: it decides, without the server; names the item does not require are dropped.
    const browser = await checkPracticeCode(
      anna,
      { ...where, code: bare, browser: { results: visible, errorKind: null, missing: ["for", "goto"] } },
      { db, runner, log: quiet },
    );
    expect(runner.requests).toHaveLength(1);
    expect(browser).toMatchObject({ passed: false, runner: "browser", missing: ["for"] });
    const rows = await codeSubmissionRepository.listRecent(db, anna.userId);
    expect(rows.filter((row) => row.runner === "browser")).toMatchObject([{ passed: false }]);

    const solution = getItem("ex-p1-05");
    if (!solution || !("solution" in solution)) throw new Error("ex-p1-05");
    const right = await checkPracticeCode(
      anna,
      { ...where, code: solution.solution, browser: { results: visible, errorKind: null, missing: [] } },
      { db, runner, log: quiet },
    );
    expect(right).toMatchObject({ passed: true, runner: "server", missing: [] });
  }, 60_000);

  it("a browser report without the requires check does not decide an item that requires constructs", async () => {
    const db = await database();
    const runner = spyRunner();
    // ex-p1-05 has no hidden tests, so a complete browser report would decide; this one predates the check.
    const out = await checkPracticeCode(
      anna,
      {
        lessonId: "p1-m2-l2",
        itemId: "ex-p1-05",
        code: "print(12)",
        browser: { results: [{ name: "prints_the_number", passed: true }], errorKind: null },
      },
      { db, runner, log: quiet },
    );
    expect(runner.requests[0]?.requires).toEqual(["for"]);
    expect(out).toMatchObject({ passed: false, runner: "server", missing: ["for"] });
  }, 60_000);

  it("Python not starting in the browser: the server runs it, within the daily cap", async () => {
    const db = await database();
    const env = { AI_DAILY_LIMIT_SERVER_RUN: "2" };
    const out = await checkPracticeCode(
      anna,
      {
        lessonId: "p1-m1-l1",
        itemId: "ex-p1-01",
        code: "print(7)",
        browser: null,
      },
      { db, runner: spyRunner(), env, log: quiet },
    );
    expect(out).toMatchObject({ passed: true, runner: "server", passedCount: 1, total: 1 });
    const ran = await runOnServer(
      anna,
      { code: "print(input() * 2)", stdin: "ab" },
      { db, runner: spyRunner(), env, log: quiet },
    );
    expect(ran.stdout.trim()).toBe("abab");
    await expect(
      runOnServer(anna, { code: "print(1)" }, { db, runner: spyRunner(), env, log: quiet }),
    ).rejects.toBeInstanceOf(DailyLimitError);
  }, 60_000);

  it("a crash on the server is stored as an error, never a pass", async () => {
    const db = await database();
    const crashing: SandboxRunner = {
      kind: "local",
      async run(): Promise<RunResult> {
        return {
          runner: "local",
          status: "timeout",
          stdout: "",
          stderr: "",
          testOutput: "",
          outputTruncated: false,
          error: null,
          testsRan: false,
          tests: [],
          missing: [],
          allPassed: false,
          durationMs: 5000,
        };
      },
      async dispose() {},
    };
    const out = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "while True: pass", browser: null },
      { db, runner: crashing, log: quiet },
    );
    expect(out.passed).toBe(false);
    const [row] = await codeSubmissionRepository.listRecent(db, anna.userId);
    expect(row).toMatchObject({ passed: false, runner: "server", errorKind: "TimeoutError" });
    await expect(
      checkPracticeCode(anna, { lessonId: "p1-m1-l1", itemId: "mc-p1-01", code: "x", browser: null }, { db }),
    ).rejects.toMatchObject({ code: "bad_request" });
    await expect(
      checkPracticeCode(
        anna,
        { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "x".repeat(100_001), browser: null },
        { db },
      ),
    ).rejects.toMatchObject({ code: "bad_request" });
  });
});

describe("what counts towards the exam (PRD Decisions 6)", () => {
  const answerOf = (itemId: string) => {
    const item = getItem(itemId);
    if (!item || !("answer" in item)) throw new Error(`no closed item ${itemId}`);
    return item.answer;
  };
  const basics = async (db: Db) =>
    (await getExamEvidence(anna, { db })).find((record) => record.objective.id === "P1.BAS.1");

  it("a falsified browser result solves nothing: only the server run counts, for practice and for the exam", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    for (const itemId of ["out-p1-01", "mc-p1-01"]) {
      await answerClosedItem(anna, { lessonId: "p1-m1-l1", itemId, choice: answerOf(itemId) }, { db });
    }
    // Wrong code, but the client claims every visible test passed: the server reruns it and refuses.
    const forged = { results: [{ name: "prints_the_number", passed: true }], errorKind: null };
    const out = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "print('nope')", browser: forged },
      { db, runner: spyRunner(), log: quiet },
    );
    expect(out).toMatchObject({ passed: false, runner: "server" });
    expect((await getLessonView(anna, "p1-m1-l1", { db })).progress.resolved).not.toContain("ex-p1-01");
    expect(await basics(db)).toMatchObject({ state: "practising", solved: 0, closedAccuracy: 1 });

    // The right program, graded by the server sandbox, solves it for both.
    const checked = await checkPracticeCode(
      anna,
      { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: forged },
      { db, runner: spyRunner(), log: quiet },
    );
    expect(checked).toMatchObject({ passed: true, runner: "server" });
    expect((await getLessonView(anna, "p1-m1-l1", { db })).progress.resolved).toContain("ex-p1-01");
    expect(await basics(db)).toMatchObject({ state: "evidenced", solved: 1 });
    expect((await getExamEvidence(bruno, { db })).every((record) => record.state === "not_started")).toBe(true);
  }, 60_000);
});
