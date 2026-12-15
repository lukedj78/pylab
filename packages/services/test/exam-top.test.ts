import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { createCurriculum, type Item, type Module } from "@pylab/curriculum";
import {
  type Db,
  examRepository,
  lessonProgressRepository,
  milestoneRepository,
  profileRepository,
  schema,
} from "@pylab/db";
import { RUBRIC_CRITERIA } from "@pylab/exam";
import { pathSteps } from "@pylab/paths";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  answerExam,
  assessFinalProject,
  getExamCard,
  getExamOutcome,
  getExamStatus,
  getExamView,
  memoryAnalytics,
  type RubricAssessor,
  setAnalyticsAdapter,
  startExam,
} from "../src/index.ts";
import { fake, seedFakeContent } from "./support.ts";

/**
 * The P5 path and the exam that completes the scale, on the fake curriculum: a synthetic P5 module, and a P5 exam
 * made for the test (the real one is content, in the database: #3). Its forms ask the P1 exam's items, three exercises
 * to write as P5 asks, and end with a final project of the test's own, graded by its tests and then by a fake assessor.
 * What is under test is what the P5 exam changes: no band above it, no next path, "completed" in place of "promoted".
 */

/** The P5 exam's final project: read numbers, print their total. */
const PROJECT_ID = "ex-p5-901";
const project = {
  id: PROJECT_ID,
  kind: "code_exercise",
  band: "P5",
  objective: fake.examItems[0]?.objective ?? "P1.BAS.1",
  title: { en: "Totals", it: "Totali" },
  prompt: { en: "Read numbers and print their total.", it: "Leggi dei numeri e stampa il totale." },
  starter: "import sys\n",
  solution: "import sys\nprint(sum(int(part) for part in sys.stdin.read().split()))",
  tests: [
    { name: "shown", stdin: "1 2 3", stdout: "6" },
    { name: "hidden", stdin: "10", stdout: "10", hidden: true },
    { name: "hidden_empty", stdin: "", stdout: "0", hidden: true },
  ],
} as Item;

/** The fake curriculum with the P5 lessons and a P5 exam with its final project. */
const top = (() => {
  const text = (value: string) => ({ en: value, it: value });
  const lesson = (id: string, objective: string) => ({
    id,
    title: text(id),
    minutes: 10,
    objectives: [objective],
    introduces: [],
    discover: { text: text(id), example: { code: "print(1)", output: "1" } },
    practice: [`${id}-a`, `${id}-b`, `${id}-c`],
    check: [`${id}-d`],
    remember: text(id),
  });
  const module = (id: string): Module =>
    ({
      id,
      band: "P5",
      title: text(id),
      summary: text(id),
      lessons: [lesson(`${id}-l1`, `${id}.a`)],
      project: {
        id: `${id}-project`,
        title: text(id),
        minutes: 20,
        objectives: [`${id}.a`],
        brief: text(id),
        item: `${id}-item`,
        remember: text(id),
      },
    }) as unknown as Module;
  const examForms = [
    ...fake.examForms,
    ...fake.examForms
      .filter((form) => form.band === "P1")
      .map((form) => ({
        band: "P5" as const,
        version: form.version,
        items: { ...form.items, write_code: form.items.write_code.slice(0, 3) },
        project: PROJECT_ID,
      })),
  ];
  return createCurriculum({
    ...fake,
    modules: [...fake.modules, module("p5-m1")],
    examItems: [...fake.examItems, project],
    examForms,
  });
})();

const anna = { userId: "user-a" };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values ('user-a', 'Anna', 'anna@a.test', true)`);
  await seedFakeContent(owner);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

const runner = createServerRunner({ client: localProcessClient() });
const options = (db: Db) => ({ db, curriculum: top, runner, log: { error: () => {}, warn: () => {} } });

/** The assessor's reviews, counted: every rubric criterion met, or all but `unmet` of them. */
let reviews = 0;
const assessorMeeting =
  (unmet = 0): RubricAssessor =>
  async () => {
    reviews++;
    return {
      criteria: RUBRIC_CRITERIA.map((criterion, index) => ({
        criterion,
        met: index >= unmet,
        line: 2,
        function: null,
        note: index >= unmet ? "Short and clear." : "Split the reading from the sum.",
      })),
    };
  };

let analytics = memoryAnalytics();
beforeEach(() => {
  reviews = 0;
  analytics = memoryAnalytics();
  setAnalyticsAdapter(analytics);
});
afterEach(() => setAnalyticsAdapter(undefined));

/** A learner on the P5 path with every step done: the P5 exam is open. */
async function readyOnP5(db: Db, earnedBand: "P4" | "P5" | null) {
  await profileRepository.upsert(db, anna.userId, { overallBand: "P5", earnedBand, currentPath: "P5_TOP" });
  for (const step of pathSteps(top, "P5_TOP"))
    await lessonProgressRepository.advance(db, anna.userId, step.id, 1, true);
}

/**
 * Answers every item of the open attempt, right or wrong, until the exam ends: the final project, handed in last, is
 * then reviewed by `assessor` when its tests pass.
 */
async function sit(db: Db, attemptId: string, right: boolean, assessor = assessorMeeting()) {
  for (;;) {
    const view = await getExamView(anna, { db, curriculum: top });
    if (view.kind !== "item") return;
    const item = top.getExamItem(view.item.id);
    if (!item) throw new Error(view.item.id);
    const answer =
      "answer" in item
        ? { kind: "choice" as const, choice: right ? item.answer : (item.answer + 1) % 4 }
        : {
            kind: "code" as const,
            code: right
              ? item.solution
              : item.kind === "fix_bug"
                ? item.code
                : item.kind === "code_exercise"
                  ? item.starter
                  : "",
          };
    const { done, assessing } = await answerExam(anna, { attemptId, itemId: item.id, ...answer }, options(db));
    if (assessing) expect(await assessFinalProject(anna, { attemptId }, { ...options(db), assessor })).toBe("finished");
    if (done) return;
  }
}

const passedEvents = () => analytics.events.filter((event) => event.event === "exam_passed");

describe("the exam that completes the scale", () => {
  it("is open at the end of the P5 path, and earning P5 with the P4 exam does not count as completing it", async () => {
    const db = await database();
    await readyOnP5(db, "P5");
    expect(await getExamStatus(anna, { db, curriculum: top })).toMatchObject({
      kind: "ready",
      band: "P5",
      intro: { target: "P5" },
    });
    // E1 of P5: the three parts of P4's shape, then the final project as the fourth.
    const status = await getExamStatus(anna, { db, curriculum: top });
    if (status.kind !== "ready") throw new Error(status.kind);
    expect(status.intro.parts.map((part) => [part.part, part.items, part.needed])).toEqual([
      [1, 12, 0.65],
      [2, 3, 2],
      [3, 2, 2],
      [4, 1, 4],
    ]);
    expect(status.intro.project).toEqual({ exercises: { required: 2, of: 3 }, rubric: { required: 4, criteria: 5 } });
    expect(await getExamCard(anna, { db, curriculum: top })).toMatchObject({
      kind: "ready",
      band: "P5",
      retake: false,
    });
    // A promoted P4 attempt (what earned P5) is not a P5 attempt: the scale is still open.
    const { attempt } = await examRepository.start(db, anna.userId, {
      band: "P4",
      version: 1,
      rulesVersion: "1",
      carried: [],
    });
    await examRepository.finish(db, anna.userId, attempt.id, { promoted: true, passedNow: [], verdict: {} });
    expect(await getExamStatus(anna, { db, curriculum: top })).toMatchObject({ kind: "ready", band: "P5" });
  });

  it("completes the scale: band P5, no next path, passed once, level milestone", async () => {
    const db = await database();
    await readyOnP5(db, "P5");
    const { attemptId } = await startExam(anna, { db, curriculum: top, seed: 0 });
    await sit(db, attemptId, true);
    // Its tests passed, so the project was reviewed: two runs, both meeting the rubric.
    expect(reviews).toBe(2);

    expect(await getExamStatus(anna, { db, curriculum: top })).toEqual({
      kind: "passed",
      band: "P5",
      earned: "P5",
      completed: true,
    });
    expect(await getExamCard(anna, { db, curriculum: top })).toEqual({
      kind: "passed",
      band: "P5",
      earned: "P5",
      completed: true,
    });
    const outcome = await getExamOutcome(anna, { db, curriculum: top });
    expect(outcome).toMatchObject({
      band: "P5",
      target: "P5",
      promoted: true,
      completesScale: true,
      nextPath: null,
      nextPathReady: false,
    });
    const profile = await profileRepository.get(db, anna.userId);
    expect(profile).toMatchObject({ earnedBand: "P5", overallBand: "P5", currentPath: "P5_TOP" });
    // Reading the result again, on every page, does not send the event again.
    await getExamStatus(anna, { db, curriculum: top });
    await getExamOutcome(anna, { db, curriculum: top });
    expect(passedEvents()).toEqual([
      expect.objectContaining({ properties: expect.objectContaining({ target: "P5" }) }),
    ]);
    expect((await milestoneRepository.list(db, anna.userId)).map((row) => row.key)).toContain("level-P5");
    // The scale is complete: the exam cannot be started again.
    await expect(startExam(anna, { db, curriculum: top })).rejects.toMatchObject({ code: "not_reachable" });
  }, 90_000);

  it("earns P5 for a learner who reached the path with the placement test, once", async () => {
    const db = await database();
    await readyOnP5(db, null);
    const { attemptId } = await startExam(anna, { db, curriculum: top, seed: 0 });
    await sit(db, attemptId, true);
    // Its tests passed, so the project was reviewed: two runs, both meeting the rubric.
    expect(reviews).toBe(2);
    expect(await getExamStatus(anna, { db, curriculum: top })).toMatchObject({ kind: "passed", completed: true });
    expect(await profileRepository.get(db, anna.userId)).toMatchObject({ earnedBand: "P5", overallBand: "P5" });
    await getExamOutcome(anna, { db, curriculum: top });
    expect(passedEvents()).toHaveLength(1);
    // Completing P5 is what earns the level milestone for a learner who came in by the placement test.
    expect((await milestoneRepository.list(db, anna.userId)).map((row) => row.key)).toContain("level-P5");
  }, 90_000);

  it("does not complete the scale on an attempt not passed", async () => {
    const db = await database();
    await readyOnP5(db, "P5");
    const { attemptId } = await startExam(anna, { db, curriculum: top, seed: 0 });
    await sit(db, attemptId, false);
    expect(await getExamStatus(anna, { db, curriculum: top })).toMatchObject({ kind: "retake_closed", band: "P5" });
    expect(await getExamOutcome(anna, { db, curriculum: top })).toMatchObject({
      promoted: false,
      completesScale: true,
    });
    expect(passedEvents()).toHaveLength(0);
  }, 90_000);

  it("does not complete the scale when the project works but the review meets 3 criteria of 5", async () => {
    const db = await database();
    await readyOnP5(db, "P5");
    const { attemptId } = await startExam(anna, { db, curriculum: top, seed: 0 });
    await sit(db, attemptId, true, assessorMeeting(2));
    expect(reviews).toBe(2);
    expect(await getExamStatus(anna, { db, curriculum: top })).toMatchObject({ kind: "retake_closed", band: "P5" });
    expect(await getExamOutcome(anna, { db, curriculum: top })).toMatchObject({
      promoted: false,
      completesScale: true,
      project: { rubric: "not_met" },
    });
    expect(await profileRepository.get(db, anna.userId)).toMatchObject({ earnedBand: "P5" });
    expect(passedEvents()).toHaveLength(0);
    expect((await milestoneRepository.list(db, anna.userId)).map((row) => row.key)).not.toContain("level-P5");
  }, 90_000);

  it("a learner who passes the P4 exam gets the P5 path, since it has lessons", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { overallBand: "P4", earnedBand: "P4", currentPath: "P4_P5" });
    // The P4 exam is not written yet: the finished attempt is stored as it will be.
    const { attempt } = await examRepository.start(db, anna.userId, {
      band: "P4",
      version: 1,
      rulesVersion: "1",
      carried: [],
    });
    await examRepository.finish(db, anna.userId, attempt.id, { promoted: true, passedNow: [], verdict: {} });
    await getExamStatus(anna, { db, curriculum: top });
    expect(await profileRepository.get(db, anna.userId)).toMatchObject({ earnedBand: "P5", currentPath: "P5_TOP" });
    expect(passedEvents()).toEqual([
      expect.objectContaining({ properties: expect.objectContaining({ target: "P5", completes_scale: false }) }),
    ]);
  });
});
