import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, type LessonProgressRow as LessonRow, profileRepository, schema } from "@pylab/db";
import { evaluateMilestones, MILESTONE_GROUPS } from "@pylab/progress-policy";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  advanceLesson,
  answerClosedItem,
  checkPracticeCode,
  earnMilestones,
  getMilestoneBoard,
  getMilestones,
  markMilestonesSeen,
  memoryAnalytics,
  milestoneFacts,
  setAnalyticsAdapter,
  startPath,
} from "../src/index.ts";
import { fake, seedFakeContent } from "./support.ts";

const anna = { userId: "user-a" };
const bruno = { userId: "user-b" };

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

beforeEach(() => setAnalyticsAdapter(memoryAnalytics()));
afterEach(() => setAnalyticsAdapter(undefined));

/** The server sandbox, as a local python3: only a server run marks an item as solved (PRD Decisions 6). */
const runner = createServerRunner({ client: localProcessClient() });

function solutionOf(itemId: string): string {
  const item = fake.getItem(itemId);
  if (!item || !("solution" in item)) throw new Error(`${itemId} has no solution`);
  return item.solution;
}

const L1 = "p1-m1-l1";
const pass = { results: [{ name: "prints_the_number", passed: true }], errorKind: null };
const fail = { results: [{ name: "prints_the_number", passed: false }], errorKind: null };
const fix = { results: [{ name: "prints_message", passed: true }], errorKind: null };
const stateOf = (views: Awaited<ReturnType<typeof getMilestones>>, id: string) => views.find((v) => v.id === id)?.state;

describe("milestones from practice", () => {
  it("a fresh learner has twelve visible milestones and none earned", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    const views = await getMilestones(anna, { db });
    expect(views).toHaveLength(12);
    expect(views.every((view) => view.state === "todo" && view.earnedAt === null && !view.isNew)).toBe(true);
    expect(views.find((view) => view.id === "level")?.key).toBe("level-P2");
  });

  it("the first passing exercise earns 'first-run' once, and the actions hand it back for the toast", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    const now = new Date("2026-12-14T10:00:00Z");
    await advanceLesson(anna, L1, 1, { db, now });
    // A closed answer, right or wrong, is not a program: it earns nothing.
    const wrong = await answerClosedItem(anna, { lessonId: L1, itemId: "out-p1-01", choice: 0 }, { db, now });
    expect(wrong.newMilestones).toEqual([]);
    const right = await answerClosedItem(anna, { lessonId: L1, itemId: "out-p1-01", choice: 1 }, { db, now });
    expect(right.newMilestones).toEqual([]);
    await advanceLesson(anna, L1, 2, { db, now });
    const first = await checkPracticeCode(
      anna,
      { lessonId: L1, itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: pass },
      { db, now, runner },
    );
    expect(first.newMilestones).toEqual(["first-run"]);
    const again = await checkPracticeCode(
      anna,
      { lessonId: L1, itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: pass },
      { db, now, runner },
    );
    expect(again.newMilestones).toEqual([]);
  });

  it("a red run then a green one earns 'error-fixed'; a solution shown does not", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    await advanceLesson(anna, L1, 1, { db });
    await answerClosedItem(anna, { lessonId: L1, itemId: "out-p1-01", choice: 1 }, { db });
    await advanceLesson(anna, L1, 2, { db });
    expect(
      (await checkPracticeCode(anna, { lessonId: L1, itemId: "ex-p1-01", code: "x", browser: fail }, { db }))
        .newMilestones,
    ).toEqual([]);
    const ok = await checkPracticeCode(
      anna,
      { lessonId: L1, itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: pass },
      { db, runner },
    );
    // The closed answer earned nothing, so the first green code run brings both.
    expect([...ok.newMilestones].sort()).toEqual(["error-fixed", "first-run"]);
  });

  it("finishing a lesson earns the lesson milestones, 'no-hints' included; Today's data and other learners are untouched", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    const now = new Date("2026-12-14T10:00:00Z");
    await advanceLesson(anna, L1, 1, { db, now });
    await answerClosedItem(anna, { lessonId: L1, itemId: "out-p1-01", choice: 1 }, { db, now });
    await advanceLesson(anna, L1, 2, { db, now });
    await checkPracticeCode(
      anna,
      { lessonId: L1, itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: pass },
      { db, now, runner },
    );
    await advanceLesson(anna, L1, 3, { db, now });
    await answerClosedItem(anna, { lessonId: L1, itemId: "mc-p1-01", choice: 0 }, { db, now });
    await advanceLesson(anna, L1, 4, { db, now });
    await checkPracticeCode(
      anna,
      { lessonId: L1, itemId: "bug-p1-01", code: solutionOf("bug-p1-01"), browser: fix },
      { db, now, runner },
    );
    const done = await advanceLesson(anna, L1, 5, { db, now });
    expect(done).toMatchObject({ step: 4, completed: true });
    expect([...done.newMilestones].sort()).toEqual(["first-lesson", "no-hints"]);
    const views = await getMilestones(anna, { db, now });
    expect(stateOf(views, "first-run")).toBe("earned");
    expect(stateOf(views, "first-try")).toBe("progress");
    // out and ex were right first time, mc was not: two of the three practice exercises.
    expect(views.find((view) => view.id === "first-try")?.progress).toEqual({ done: 2, total: 3 });
    expect(stateOf(views, "sessions-3")).toBe("progress");
    expect(views.find((view) => view.id === "first-lesson")?.earnedAt).toBeInstanceOf(Date);
    expect(await getMilestones(bruno, { db })).toSatisfy((rows: typeof views) =>
      rows.every((row) => row.state === "todo"),
    );
  });

  it("'new' stays until the learner has seen it", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    await advanceLesson(anna, L1, 1, { db });
    await answerClosedItem(anna, { lessonId: L1, itemId: "out-p1-01", choice: 1 }, { db });
    await advanceLesson(anna, L1, 2, { db });
    await checkPracticeCode(
      anna,
      { lessonId: L1, itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: pass },
      { db, runner },
    );
    expect((await getMilestones(anna, { db })).find((v) => v.id === "first-run")?.isNew).toBe(true);
    await markMilestonesSeen(anna, ["first-run"], { db });
    expect((await getMilestones(anna, { db })).find((v) => v.id === "first-run")?.isNew).toBe(false);
  });

  it("the level milestone is earned with the band the exam gave, and stays when the path moves on", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    expect((await getMilestones(anna, { db })).find((v) => v.id === "level")).toMatchObject({
      key: "level-P2",
      state: "todo",
    });
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P2" });
    expect(await earnMilestones(anna, { db })).toEqual(["level-P2"]);
    expect(await earnMilestones(anna, { db })).toEqual([]);
    expect((await getMilestones(anna, { db })).find((v) => v.id === "level")).toMatchObject({
      key: "level-P2",
      state: "earned",
    });
  });

  it("the board counts the weeks, the series and the sessions in all", async () => {
    const db = await database();
    await startPath(anna, "P1_P2", { db });
    const empty = await getMilestoneBoard(anna, { db, now: new Date("2026-12-18T10:00:00Z") });
    expect(empty).toMatchObject({ streakWeeks: 0, recordWeeks: 0, totalSessions: 0 });
    expect(empty.weeks).toHaveLength(13);
    expect(empty.milestones).toHaveLength(12);
    // One passing attempt on Monday 14 December: one session, the current week, still going.
    const now = new Date("2026-12-14T10:00:00Z");
    await advanceLesson(anna, L1, 1, { db, now });
    await answerClosedItem(anna, { lessonId: L1, itemId: "out-p1-01", choice: 1 }, { db, now });
    await advanceLesson(anna, L1, 2, { db, now });
    await checkPracticeCode(
      anna,
      { lessonId: L1, itemId: "ex-p1-01", code: solutionOf("ex-p1-01"), browser: pass },
      { db, now, runner },
    );
    const board = await getMilestoneBoard(anna, { db, now: new Date("2026-12-18T10:00:00Z") });
    expect(board.totalSessions).toBe(1);
    expect(board.weeks.at(-1)).toMatchObject({ start: "2026-12-14", practisedDays: 1, state: "current" });
    expect(board.recordWeeks).toBe(0);
  });

  it("never throws: a failing evaluation hands back nothing and does not stop the practice", async () => {
    const broken = {} as Db;
    expect(await earnMilestones(anna, { db: broken })).toEqual([]);
  });
});

describe("the facts behind the rules", () => {
  const row = (lessonId: string, patch: Partial<LessonRow> = {}): LessonRow => ({
    userId: "user-a",
    lessonId,
    step: 4,
    solutionShown: [],
    hints: {},
    startedAt: new Date("2026-12-14T09:00:00Z"),
    updatedAt: new Date("2026-12-14T09:00:00Z"),
    completedAt: new Date("2026-12-14T09:10:00Z"),
    ...patch,
  });
  const at = (iso: string) => new Date(iso);
  const attempt = (itemId: string, passed: boolean, when: string) => ({
    itemId,
    passed,
    at: at(when),
    verified: true,
    context: "practice" as const,
  });
  const rome = "Europe/Rome";

  it("a module counts as completed only with every lesson and the mini-project", () => {
    const module = fake.modules[0];
    if (!module) throw new Error("no module");
    const ids = [...module.lessons.map((lesson) => lesson.id), module.project.id];
    const rows = ids.map((id) => row(id));
    expect(milestoneFacts(fake, rows, [], "2026-12-14", rome).modulesCompleted).toBe(1);
    expect(milestoneFacts(fake, rows.slice(0, -1), [], "2026-12-14", rome).modulesCompleted).toBe(0);
  });

  it("three exercises of one lesson right at the first attempt make 'first-try'", () => {
    const [a, b, c] = fake.modules[0]?.lessons[0]?.practice ?? [];
    if (!a || !b || !c) throw new Error("lesson needs three exercises");
    const first = [a, b, c].map((id) => attempt(id, true, "2026-12-14T09:00:00Z"));
    expect(milestoneFacts(fake, [row("p1-m1-l1")], first, "2026-12-14", rome).bestFirstTryInLesson).toBe(3);
    const retried = [
      attempt(a, false, "2026-12-14T09:00:00Z"),
      attempt(a, true, "2026-12-14T09:01:00Z"),
      ...first.slice(1),
    ];
    expect(milestoneFacts(fake, [row("p1-m1-l1")], retried, "2026-12-14", rome).bestFirstTryInLesson).toBe(2);
  });

  it("'error fixed' needs a red then a green code run, and not a shown solution", () => {
    const outcomes = [
      attempt("ex-p1-01", false, "2026-12-14T09:00:00Z"),
      attempt("ex-p1-01", true, "2026-12-14T09:05:00Z"),
    ];
    expect(milestoneFacts(fake, [row("p1-m1-l1")], outcomes, "2026-12-14", rome).errorsFixed).toBe(1);
    expect(
      milestoneFacts(fake, [row("p1-m1-l1", { solutionShown: ["ex-p1-01"] })], outcomes, "2026-12-14", rome)
        .errorsFixed,
    ).toBe(0);
    expect(milestoneFacts(fake, [], [outcomes[1] as (typeof outcomes)[number]], "2026-12-14", rome).errorsFixed).toBe(
      0,
    );
  });

  it("a lesson finished after a hint or a shown solution is not 'without help'", () => {
    const facts = (patch: Partial<LessonRow>) =>
      milestoneFacts(fake, [row("p1-m1-l1", patch)], [], "2026-12-14", rome).lessonsWithoutHelp;
    expect(facts({})).toBe(1);
    expect(facts({ hints: { "ex-p1-01": 1 } })).toBe(0);
    expect(facts({ solutionShown: ["ex-p1-01"] })).toBe(0);
    expect(facts({ completedAt: null })).toBe(0);
  });

  it("days and weeks are counted in the learner's time zone", () => {
    // 23:30 UTC on Sunday 2026-12-13 is already Monday 00:30 in Rome: the next week.
    const outcomes = [
      attempt("ex-p1-01", true, "2026-12-13T23:30:00Z"),
      attempt("ex-p1-01", true, "2026-12-09T10:00:00Z"),
      attempt("ex-p1-01", true, "2026-12-10T10:00:00Z"),
    ];
    const rome1 = milestoneFacts(fake, [], outcomes, "2026-12-14", rome);
    expect(rome1.practiceDays).toBe(3);
    expect(rome1.bestWeekDays).toBe(2);
    expect(milestoneFacts(fake, [], outcomes, "2026-12-14", "UTC").bestWeekDays).toBe(3);
  });

  it("placement and exam runs are not practice days", () => {
    const outcomes = [
      { ...attempt("ex-p1-01", true, "2026-12-14T10:00:00Z"), context: "placement" as const },
      { ...attempt("ex-p1-01", true, "2026-12-13T10:00:00Z"), context: "exam" as const },
    ];
    const facts = milestoneFacts(fake, [], outcomes, "2026-12-14", rome);
    expect(facts.practiceDays).toBe(0);
    expect(facts.bestWeekDays).toBe(0);
  });

  it("an AI lesson counts like a Python one for the constancy milestones (#13)", () => {
    const ai = fake.aiModules[0];
    const python = fake.modules[0];
    if (!ai?.project || !python) throw new Error("no A1 or first Python module");
    // Five days in each of four weeks in a row, from Monday 23 November to Friday 18 December 2026.
    const mondays = ["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14"];
    const days = mondays.flatMap((monday) =>
      [0, 1, 2, 3, 4].map((offset) => new Date(Date.parse(`${monday}T10:00:00Z`) + offset * 86_400_000).toISOString()),
    );
    // Every step of the module finished on the first day, and its first exercise passed on each of the twenty days.
    const factsOf = (steps: readonly string[], itemId: string) =>
      milestoneFacts(
        fake,
        steps.map((id) => row(id, { completedAt: at(days[0] ?? "") })),
        days.map((day) => attempt(itemId, true, day)),
        "2026-12-18",
        rome,
      );
    const earned = (facts: ReturnType<typeof milestoneFacts>) =>
      evaluateMilestones(facts, null)
        .filter((status) => MILESTONE_GROUPS[status.id] !== "method" && status.state === "earned")
        .map((status) => status.id);

    const aiFacts = factsOf([...ai.lessons.map((lesson) => lesson.id), ai.project.id], "ex-a1-01");
    const pythonFacts = factsOf([...python.lessons.map((lesson) => lesson.id), python.project.id], "ex-p1-01");
    // The item and the lessons are looked up in the curriculum: an AI one must be found like a Python one.
    expect(aiFacts).toMatchObject({
      practiceDays: 20,
      bestWeekDays: 5,
      streakWeeks: 4,
      passedAttempts: 20,
      bestFirstTryInLesson: 1,
      modulesCompleted: 1,
      lessonsCompleted: ai.lessons.length + 1,
      lessonsWithoutHelp: ai.lessons.length + 1,
    });
    for (const key of [
      "practiceDays",
      "bestWeekDays",
      "streakWeeks",
      "passedAttempts",
      "bestFirstTryInLesson",
      "modulesCompleted",
    ] as const) {
      expect(aiFacts[key], key).toBe(pythonFacts[key]);
    }
    expect(earned(aiFacts)).toEqual([
      "first-run",
      "first-lesson",
      "first-module",
      "sessions-3",
      "sessions-10",
      "week-full",
      "streak-4",
    ]);
    expect(earned(aiFacts)).toEqual(earned(pythonFacts));
  });
});
