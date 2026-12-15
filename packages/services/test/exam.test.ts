import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import {
  codeSubmissionRepository,
  type Db,
  examRepository,
  itemAnswerRepository,
  lessonProgressRepository,
  profileRepository,
  schema,
} from "@pylab/db";
import { lessonPages, pathSteps } from "@pylab/paths";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  answerExam,
  DailyLimitError,
  type ExamAnswer,
  getExamCard,
  getExamOutcome,
  getExamStatus,
  getExamView,
  getTraining,
  memoryAnalytics,
  nextBand,
  PracticeError,
  setAnalyticsAdapter,
  startExam,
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

const runner = createServerRunner({ client: localProcessClient() });
const options = (db: Db) => ({ db, runner, log: { error: () => {}, warn: () => {} } });

let analytics = memoryAnalytics();
beforeEach(() => {
  analytics = memoryAnalytics();
  setAnalyticsAdapter(analytics);
});
afterEach(() => setAnalyticsAdapter(undefined));

/** A learner on P1→P2 with every step of the path done: the exam is open. */
async function readyLearner(db: Db, learner = anna) {
  await profileRepository.upsert(db, learner.userId, { overallBand: "P1", currentPath: "P1_P2" });
  for (const step of pathSteps(fake, "P1_P2"))
    await lessonProgressRepository.advance(db, learner.userId, step.id, 1, true);
}

/** A learner who earned P2 and did every step of P2→P3: the P2 exam is open. */
async function readyP2Learner(db: Db, learner = anna) {
  await profileRepository.upsert(db, learner.userId, { overallBand: "P2", earnedBand: "P2", currentPath: "P2_P3" });
  for (const step of pathSteps(fake, "P2_P3"))
    await lessonProgressRepository.advance(db, learner.userId, step.id, 1, true);
}

/** A learner who earned P3 and did every step of P3→P4: the P3 exam is open. */
async function readyP3Learner(db: Db, learner = anna) {
  await profileRepository.upsert(db, learner.userId, { overallBand: "P3", earnedBand: "P3", currentPath: "P3_P4" });
  for (const step of pathSteps(fake, "P3_P4"))
    await lessonProgressRepository.advance(db, learner.userId, step.id, 1, true);
}

function answerTo(attemptId: string, itemId: string, right: boolean): ExamAnswer {
  const item = fake.getExamItem(itemId);
  if (!item) throw new Error(itemId);
  if ("answer" in item)
    return { attemptId, itemId, kind: "choice", choice: right ? item.answer : (item.answer + 1) % 4 };
  const code = item.kind === "fix_bug" ? item.code : item.kind === "code_exercise" ? item.starter : "";
  return { attemptId, itemId, kind: "code", code: right ? item.solution : code };
}

/** Answers every item the attempt asks, right unless `wrong` says otherwise; returns the skills seen in order. */
async function sit(db: Db, attemptId: string, wrong: (itemId: string) => boolean = () => false) {
  const seen: string[] = [];
  for (;;) {
    const view = await getExamView(anna, { db });
    if (view.kind !== "item") break;
    seen.push(`${view.part}:${view.skill}`);
    const { done } = await answerExam(anna, answerTo(attemptId, view.item.id, !wrong(view.item.id)), options(db));
    if (done) break;
  }
  return seen;
}

const refused = (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toSatisfy((error) => error instanceof PracticeError && error.code === code);

describe("the exam's gate", () => {
  it("opens only on a path whose every step is done and whose band has an exam", async () => {
    const db = await database();
    expect(await getExamStatus(anna, { db })).toEqual({ kind: "no_path" });
    await profileRepository.upsert(db, anna.userId, { currentPath: "P4_P5" });
    expect(await getExamStatus(anna, { db })).toEqual({ kind: "no_exam", band: "P4" });
    // Only the band of this path counts as earned: a lower band does not.
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P3" });
    expect(await getExamStatus(anna, { db })).toEqual({ kind: "no_exam", band: "P4" });
    await profileRepository.upsert(db, anna.userId, { earnedBand: null });
    await profileRepository.upsert(db, anna.userId, { currentPath: "P1_P2" });
    const notReady = await getExamStatus(anna, { db });
    expect(notReady).toMatchObject({ kind: "not_ready", band: "P1", intro: { target: "P2", minutes: 55 } });
    if (notReady.kind !== "not_ready") throw new Error(notReady.kind);
    expect(notReady.intro.parts.map((part) => [part.part, part.items, part.needed])).toEqual([
      [1, 12, 0.65],
      [2, 4, 3],
      [3, 2, 2],
    ]);
    await refused(startExam(anna, { db }), "not_reachable");
    await readyLearner(db);
    expect(await getExamStatus(anna, { db })).toMatchObject({ kind: "ready", band: "P1", retake: false });
    expect(nextBand("P5")).toBeNull();
  });
});

describe("the top of the scale", () => {
  it("gives P5 an exam target of its own and no band above it", async () => {
    const db = await database();
    // The P5 lessons and exam are not written yet: the path shows "no exam", and having earned P5 with the P4 exam
    // is not having completed the scale.
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P5", currentPath: "P5_TOP" });
    expect(await getExamStatus(anna, { db })).toEqual({ kind: "no_exam", band: "P5" });
    expect(await getExamCard(anna, { db })).toMatchObject({ kind: "locked", band: "P5" });
  });

  it("passing the P4 exam earns P5 but leaves the path alone while the fake curriculum has no P5 lessons", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { overallBand: "P4", earnedBand: "P4", currentPath: "P4_P5" });
    const { attempt } = await examRepository.start(db, anna.userId, {
      band: "P4",
      version: 1,
      rulesVersion: "1",
      carried: [],
    });
    await examRepository.finish(db, anna.userId, attempt.id, { promoted: true, passedNow: [], verdict: {} });
    await getExamStatus(anna, { db });
    expect(await profileRepository.get(db, anna.userId)).toMatchObject({ earnedBand: "P5", currentPath: "P4_P5" });
    expect(analytics.events.filter((event) => event.event === "exam_passed")).toHaveLength(1);
  });
});

describe("the exam card (D1, C1)", () => {
  it("is locked with the readiness, then ready, under way, and shows the retry date after a miss", async () => {
    const db = await database();
    expect(await getExamCard(anna, { db })).toEqual({ kind: "none" });
    await profileRepository.upsert(db, anna.userId, { currentPath: "P1_P2" });
    const locked = await getExamCard(anna, { db });
    expect(locked).toMatchObject({
      kind: "locked",
      band: "P1",
      readiness: { ready: false, modules: { done: 0, total: 2 } },
    });
    if (locked.kind !== "locked") throw new Error(locked.kind);
    expect(locked.readiness.objectives.covered).toBe(0);
    expect(locked.readiness.objectives.total).toBeGreaterThan(0);
    await readyLearner(db);
    expect(await getExamCard(anna, { db })).toMatchObject({ kind: "ready", band: "P1", retake: false });
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    expect(await getExamCard(anna, { db })).toEqual({ kind: "in_progress", band: "P1" });
    const form = fake.examForm("P1", 1);
    if (!form) throw new Error("no form");
    const debug = new Set(form.items.debug);
    await sit(db, attemptId, (id) => debug.has(id));
    const finishedAt = (await examRepository.lastFinished(db, anna.userId))?.finishedAt;
    const card = await getExamCard(anna, { db });
    expect(card).toMatchObject({ kind: "retry", band: "P1", sessionsMissing: 5 });
    if (card.kind !== "retry" || !finishedAt) throw new Error(card.kind);
    expect(card.opensOn.getTime() - finishedAt.getTime()).toBe(7 * 86_400_000);
  }, 60_000);

  it("opens the P2 exam at the end of P2→P3, and shows the level once earned", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { currentPath: "P2_P3" });
    expect(await getExamCard(anna, { db })).toMatchObject({ kind: "locked", band: "P2" });
    for (const step of pathSteps(fake, "P2_P3"))
      await lessonProgressRepository.advance(db, anna.userId, step.id, 1, true);
    // The P2 exam is written (#145): the card opens it.
    expect(await getExamCard(anna, { db })).toMatchObject({ kind: "ready", band: "P2", retake: false });
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P3" });
    expect(await getExamCard(anna, { db })).toEqual({ kind: "passed", band: "P2", earned: "P3", completed: false });
  });

  it("opens the P3 exam at the end of P3→P4, and shows the level once earned", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { currentPath: "P3_P4" });
    expect(await getExamCard(anna, { db })).toMatchObject({ kind: "locked", band: "P3" });
    for (const step of pathSteps(fake, "P3_P4"))
      await lessonProgressRepository.advance(db, anna.userId, step.id, 1, true);
    // The P3 exam is written (#147): the card opens it.
    expect(await getExamCard(anna, { db })).toMatchObject({ kind: "ready", band: "P3", retake: false });
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4" });
    expect(await getExamCard(anna, { db })).toEqual({ kind: "passed", band: "P3", earned: "P4", completed: false });
  });

  it("keeps the card locked on a path with no lessons yet, and shows the level once earned", async () => {
    const db = await database();
    // P4 has neither lessons nor an exam yet, so nothing is ready.
    await profileRepository.upsert(db, anna.userId, { currentPath: "P4_P5" });
    expect(await getExamCard(anna, { db })).toMatchObject({ kind: "locked", band: "P4" });
    await profileRepository.upsert(db, anna.userId, { earnedBand: "P4" });
    expect(await getExamCard(anna, { db })).toEqual({ kind: "passed", band: "P4", earned: "P4", completed: false });
  });
});

describe("the exam card counts only server-verified results (PRD Decisions 6, #174)", () => {
  type Finish = { closedRight: boolean; runner: "browser" | "server"; solutionShown: boolean };

  /** Every item of every step of P1→P2 answered, then the step finished: how depends on `finish`. */
  async function finishPath(db: Db, finish: Finish) {
    await profileRepository.upsert(db, anna.userId, { overallBand: "P1", currentPath: "P1_P2" });
    for (const step of pathSteps(fake, "P1_P2")) {
      for (const page of lessonPages(step)) {
        if (page.kind !== "item") continue;
        const item = fake.getItem(page.itemId);
        if (!item) throw new Error(page.itemId);
        if ("answer" in item) {
          const choice = finish.closedRight ? item.answer : (item.answer + 1) % 4;
          await itemAnswerRepository.record(db, anna.userId, {
            itemId: item.id,
            context: "practice",
            choice,
            correct: finish.closedRight,
          });
          continue;
        }
        if (finish.solutionShown) await lessonProgressRepository.markSolutionShown(db, anna.userId, step.id, item.id);
        await codeSubmissionRepository.record(db, anna.userId, {
          itemId: item.id,
          context: "practice",
          runner: finish.runner,
          code: item.solution,
          results: item.tests.map((test) => ({ name: test.name, passed: true })),
        });
      }
      await lessonProgressRepository.advance(db, anna.userId, step.id, 1, true);
    }
    const card = await getExamCard(anna, { db });
    if (card.kind !== "ready") throw new Error(card.kind);
    return card.objectives;
  }

  // Every P1 objective asks for a program or a fix solved with its tests, so without one server-graded solve none counts.
  it("a path finished only with browser-graded checks opens the exam, but backs no objective", async () => {
    const db = await database();
    const objectives = await finishPath(db, { closedRight: true, runner: "browser", solutionShown: false });
    expect(objectives.total).toBeGreaterThan(0);
    expect(objectives.covered).toBe(0);
  });

  it("code solved only after the solution was shown backs no objective", async () => {
    const db = await database();
    const objectives = await finishPath(db, { closedRight: true, runner: "server", solutionShown: true });
    expect(objectives.covered).toBe(0);
  });

  it("wrong closed answers keep objectives out even with every program solved on the server", async () => {
    const db = await database();
    const objectives = await finishPath(db, { closedRight: false, runner: "server", solutionShown: false });
    expect(objectives.covered).toBeLessThan(objectives.total);
  });

  it("a path finished with server-verified answers shows every objective", async () => {
    const db = await database();
    const objectives = await finishPath(db, { closedRight: true, runner: "server", solutionShown: false });
    expect(objectives.total).toBeGreaterThan(0);
    expect(objectives.covered).toBe(objectives.total);
  });

  it("the locked card counts verified results before the modules are finished", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { currentPath: "P1_P2" });
    const [first] = pathSteps(fake, "P1_P2");
    if (!first) throw new Error("no steps");
    const before = await getExamCard(anna, { db });
    if (before.kind !== "locked") throw new Error(before.kind);
    expect(before.readiness.objectives.covered).toBe(0);
    // Server-verified evidence for one objective, the lesson itself never finished.
    const objective = first.objectives[0];
    const items = fake.items.filter((item) => item.objective === objective);
    for (const item of items) {
      if ("answer" in item) {
        await itemAnswerRepository.record(db, anna.userId, {
          itemId: item.id,
          context: "practice",
          choice: item.answer,
          correct: true,
        });
      } else {
        await codeSubmissionRepository.record(db, anna.userId, {
          itemId: item.id,
          context: "practice",
          runner: "server",
          code: item.solution,
          results: item.tests.map((test) => ({ name: test.name, passed: true })),
        });
      }
    }
    const after = await getExamCard(anna, { db });
    expect(after).toMatchObject({ kind: "locked", readiness: { ready: false, modules: { done: 0 } } });
    if (after.kind !== "locked") throw new Error(after.kind);
    expect(after.readiness.objectives.covered).toBe(1);
  });
});

describe("an exam attempt", () => {
  it("keeps its version across reloads and serves no key, solution or hidden test", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 1 });
    expect((await startExam(anna, { db, seed: 2 })).attemptId).toBe(attemptId);
    const attempt = await examRepository.get(db, anna.userId, attemptId);
    expect(attempt?.version).toBe(2);
    const view = await getExamView(anna, { db });
    expect(await getExamView(anna, { db })).toEqual(view);
    if (view.kind !== "item") throw new Error("no item");
    expect(view).toMatchObject({ part: 1, partIndex: 1, parts: 3, position: 1, answered: 0, total: 18 });
    expect(view.item.id).toBe(fake.examForm("P1", 2)?.items.read_code[0]);
    expect(view.endsAt.getTime() - (attempt?.startedAt.getTime() ?? 0)).toBe(15 * 60_000);
    expect(JSON.stringify(view)).not.toMatch(/"answer"|"solution"|"rationale"|"hidden"/);
    expect(await getExamStatus(anna, { db })).toMatchObject({ kind: "in_progress", attemptId });
    expect(analytics.events.filter((event) => event.event === "exam_started")).toEqual([
      expect.objectContaining({ distinctId: anna.userId, properties: { target: "P2", retake: false, locale: "en" } }),
    ]);
  });

  it("refuses answers out of turn, of the wrong kind, twice, or from another learner", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const form = fake.examForm("P1", 1);
    if (!form) throw new Error("no form");
    const first = form.items.read_code[0] as string;
    await refused(answerExam(anna, answerTo(attemptId, form.items.debug[0] as string, true), options(db)), "conflict");
    await refused(
      answerExam(anna, { attemptId, itemId: first, kind: "choice", choice: 7 }, options(db)),
      "bad_request",
    );
    await refused(answerExam(anna, { attemptId, itemId: first, kind: "code", code: "x" }, options(db)), "bad_request");
    await refused(answerExam(bruno, answerTo(attemptId, first, true), options(db)), "not_found");
    await answerExam(anna, answerTo(attemptId, first, true), options(db));
    await refused(answerExam(anna, answerTo(attemptId, first, true), options(db)), "conflict");
  });

  it("lets the learner pick any exercise of a code part not handed in yet", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const form = fake.examForm("P1", 1);
    if (!form) throw new Error("no form");
    for (const id of [...form.items.read_code, ...form.items.concepts]) {
      await answerExam(anna, answerTo(attemptId, id, true), options(db));
    }
    const third = form.items.write_code[2] as string;
    const picked = await getExamView(anna, { db, itemId: third });
    expect(picked).toMatchObject({ part: 2, partIndex: 2, position: 3, item: { id: third } });
    await answerExam(anna, answerTo(attemptId, third, true), options(db));
    const after = await getExamView(anna, { db, itemId: third });
    if (after.kind !== "item") throw new Error("no item");
    expect(after.item.id).toBe(form.items.write_code[0]);
    expect(after.items.map((item) => item.done)).toEqual([false, false, true, false]);
  });

  it("all right: promoted to P2, earned band on the profile, exam_passed once", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const seen = await sit(db, attemptId);
    expect([...new Set(seen)]).toEqual(["1:read_code", "1:concepts", "2:write_code", "3:debug"]);
    expect(await getExamView(anna, { db })).toEqual({ kind: "none" });
    const profile = await profileRepository.get(db, anna.userId);
    // The P2 lessons exist, so the promotion moves the learner on to the P2 path.
    expect(profile).toMatchObject({ earnedBand: "P2", overallBand: "P2", currentPath: "P2_P3" });
    const outcome = await getExamOutcome(anna, { db });
    expect(outcome).toMatchObject({ attemptId, band: "P1", target: "P2", promoted: true, nextPath: "P2_P3" });
    expect(outcome?.parts).toEqual([
      { part: 1, passed: true, carried: false, score: 1, of: 1, needed: 0.65 },
      { part: 2, passed: true, carried: false, score: 4, of: 4, needed: 3 },
      { part: 3, passed: true, carried: false, score: 2, of: 2, needed: 2 },
    ]);
    const passed = analytics.events.filter((event) => event.event === "exam_passed");
    expect(passed).toHaveLength(1);
    expect(passed[0]?.properties).toMatchObject({ target: "P2", retake: false, locale: "en" });
    // On the P2 path now, with none of its lessons done: its exam waits for them.
    expect(await getExamStatus(anna, { db })).toMatchObject({ kind: "not_ready", band: "P2", intro: { target: "P3" } });
  }, 60_000);

  it("a missed part: not promoted, the parts passed carried, the next attempt waits", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const form = fake.examForm("P1", 1);
    if (!form) throw new Error("no form");
    const debug = new Set(form.items.debug);
    await sit(db, attemptId, (id) => debug.has(id));
    const outcome = await getExamOutcome(anna, { db });
    expect(outcome?.promoted).toBe(false);
    expect(outcome?.parts.map((part) => part.passed)).toEqual([true, true, false]);
    expect((await profileRepository.get(db, anna.userId))?.earnedBand).toBeNull();
    expect(analytics.events.filter((event) => event.event === "exam_passed")).toEqual([]);
    const status = await getExamStatus(anna, { db });
    expect(status).toMatchObject({
      kind: "retake_closed",
      sessionsMissing: 5,
      intro: { carried: ["read_code", "write_code", "concepts"] },
    });
    if (status.kind !== "retake_closed") throw new Error(status.kind);
    expect(status.intro.parts.map((part) => part.part)).toEqual([3]);
  }, 60_000);

  it("updates the path on the objectives missed: five sessions, then the retry with only the parts missed", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const form = fake.examForm("P1", 1);
    if (!form) throw new Error("no form");
    const writeCode = new Set(form.items.write_code.slice(0, 2));
    await sit(db, attemptId, (id) => writeCode.has(id));
    const finished = (await examRepository.lastFinished(db, anna.userId))?.finishedAt;
    if (!finished) throw new Error("not finished");

    // E4: parts 1 and 3 passed, part 2 at 2 of 4 when 3 are needed; what to train comes from the exercises missed.
    const outcome = await getExamOutcome(anna, { db });
    expect(outcome?.promoted).toBe(false);
    expect(outcome?.parts.map((part) => [part.passed, part.score, part.of, part.needed])).toEqual([
      [true, 1, 1, 0.65],
      [false, 2, 4, 3],
      [true, 2, 2, 2],
    ]);
    const missed = [...new Set([...writeCode].map((id) => fake.getExamItem(id)?.objective))];
    expect(outcome?.training?.missed.map((objective) => objective.id)).toEqual(missed);
    expect(outcome?.partialValidDays).toBe(30);

    // Five sessions on those objectives, none done; the retry waits seven days and the five sessions.
    const training = await getTraining(anna, { db });
    expect(training?.sessions).toHaveLength(5);
    expect(training?.sessions.every((session) => missed.includes(session.objective) && !session.done)).toBe(true);
    expect(training?.next?.number).toBe(1);
    expect(training?.retry).toMatchObject({ sessionsMissing: 5 });
    expect(training?.retry?.opensOn.getTime()).toBe(finished.getTime() + 7 * 86_400_000);

    // Practice on another objective counts for nothing; on a missed one, one session a day.
    const other = fake.items.find((item) => item.kind === "multiple_choice" && !missed.includes(item.objective));
    const onMissed = fake.items.find((item) => item.kind === "multiple_choice" && missed.includes(item.objective));
    if (!other || !onMissed) throw new Error("no items");
    await itemAnswerRepository.record(db, anna.userId, {
      itemId: other.id,
      context: "practice",
      choice: 0,
      correct: true,
    });
    expect((await getTraining(anna, { db }))?.retry?.sessionsMissing).toBe(5);
    for (let day = 1; day <= 5; day += 1) {
      const row = await itemAnswerRepository.record(db, anna.userId, {
        itemId: onMissed.id,
        context: "practice",
        choice: 0,
        correct: false,
      });
      const at = new Date(finished.getTime() + day * 86_400_000);
      // As the owner: the app role may not rewrite a row's time.
      await db.execute(sql`reset role`);
      await db.execute(sql`update item_answers set created_at = ${at.toISOString()} where id = ${row.id}`);
      await db.execute(sql`set role app_rls`);
      if (day === 2) {
        const midway = await getTraining(anna, { db });
        expect(midway?.sessions.map((session) => session.done)).toEqual([true, true, false, false, false]);
        expect(midway?.next?.number).toBe(3);
      }
    }
    const later = new Date(finished.getTime() + 8 * 86_400_000);
    const ready = await getTraining(anna, { db, now: later });
    expect(ready?.next).toBeNull();
    expect(ready?.retry).toBeNull();

    // The new attempt asks only part 2, the skill not passed.
    const status = await getExamStatus(anna, { db, now: later });
    expect(status).toMatchObject({
      kind: "ready",
      retake: true,
      intro: { carried: ["read_code", "debug", "concepts"] },
    });
    if (status.kind !== "ready") throw new Error(status.kind);
    expect(status.intro.parts.map((part) => part.part)).toEqual([2]);
  }, 60_000);

  it("finishes an attempt whose last answer was stored but whose finish was lost", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const form = fake.examForm("P1", 1);
    if (!form) throw new Error("no form");
    for (const skill of ["read_code", "concepts", "write_code", "debug"] as const) {
      for (const itemId of form.items[skill]) {
        await examRepository.record(db, anna.userId, { attemptId, skill, itemId, choice: null, correct: true });
      }
    }
    expect(await getExamView(anna, { db })).toEqual({ kind: "none" });
    expect(await getExamOutcome(anna, { db })).toMatchObject({ attemptId, promoted: true });
  });

  it("repairs a promotion whose profile write was lost, and sends exam_passed once", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    await examRepository.finish(db, anna.userId, attemptId, { promoted: true, passedNow: [], verdict: {} });
    expect((await profileRepository.get(db, anna.userId))?.earnedBand).toBeNull();
    // The status read repairs the promotion: the learner is on the P2 path, whose exam waits for its lessons.
    expect(await getExamStatus(anna, { db })).toMatchObject({ kind: "not_ready", band: "P2" });
    expect((await profileRepository.get(db, anna.userId))?.earnedBand).toBe("P2");
    await getExamOutcome(anna, { db });
    expect(analytics.events.filter((event) => event.event === "exam_passed")).toHaveLength(1);
  });

  it("records nothing when the sandbox itself fails, and counts the learner's own crash as a failed hand-in", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const form = fake.examForm("P1", 1);
    if (!form) throw new Error("no form");
    for (const id of [...form.items.read_code, ...form.items.concepts]) {
      await answerExam(anna, answerTo(attemptId, id, true), options(db));
    }
    const [first, second] = form.items.write_code as string[];
    if (!first || !second) throw new Error("no exercises");
    const down = {
      run: async () => {
        throw new Error("sandbox unreachable");
      },
    };
    await expect(
      answerExam(anna, answerTo(attemptId, first, true), { ...options(db), runner: down as never }),
    ).rejects.toThrow();
    expect((await examRepository.responses(db, anna.userId, attemptId)).map((row) => row.itemId)).not.toContain(first);
    await answerExam(anna, answerTo(attemptId, first, true), options(db));

    // os._exit or the memory limit: the harness prints nothing and the runner says "crashed". That is the program's
    // fault, so it is graded like any failure instead of being retried for ever.
    const crashing = {
      run: async () => ({
        status: "crashed" as const,
        stdout: "",
        stderr: "",
        tests: [],
        allPassed: false,
        durationMs: 0,
      }),
    };
    await answerExam(anna, answerTo(attemptId, second, true), { ...options(db), runner: crashing as never });
    const stored = (await examRepository.responses(db, anna.userId, attemptId)).find((row) => row.itemId === second);
    expect(stored?.correct).toBe(false);
  });

  it("caps exam hand-ins per day on their own counter, apart from practice runs", async () => {
    const db = await database();
    await readyLearner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const form = fake.examForm("P1", 1);
    if (!form) throw new Error("no form");
    for (const id of [...form.items.read_code, ...form.items.concepts]) {
      await answerExam(anna, answerTo(attemptId, id, true), options(db));
    }
    const [first, second] = form.items.write_code as string[];
    if (!first || !second) throw new Error("no exercises");
    const capped = { ...options(db), env: { AI_DAILY_LIMIT_EXAM_RUN: "1" } };
    await answerExam(anna, answerTo(attemptId, first, true), capped);
    await expect(answerExam(anna, answerTo(attemptId, second, true), capped)).rejects.toBeInstanceOf(DailyLimitError);
  });
});

describe("the P2 exam", () => {
  it("opens at the end of P2→P3 and, all right, promotes to P3 and moves the learner to the P3 lessons", async () => {
    const db = await database();
    await readyP2Learner(db);
    expect(await getExamStatus(anna, { db })).toMatchObject({ kind: "ready", band: "P2", intro: { target: "P3" } });
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const attempt = await examRepository.get(db, anna.userId, attemptId);
    expect(attempt).toMatchObject({ band: "P2" });
    const seen = await sit(db, attemptId);
    expect(seen).toHaveLength(18);
    const outcome = await getExamOutcome(anna, { db });
    // P3 has lessons (#146): the learner moves on to P3→P4, whose exam waits for its lessons.
    expect(outcome).toMatchObject({ attemptId, band: "P2", target: "P3", promoted: true, nextPathReady: true });
    expect(await profileRepository.get(db, anna.userId)).toMatchObject({ earnedBand: "P3", currentPath: "P3_P4" });
    expect(await getExamStatus(anna, { db })).toMatchObject({ kind: "not_ready", band: "P3", intro: { target: "P4" } });
  }, 120_000);

  it("with both bugs left in: not promoted, P2 stays the earned band", async () => {
    const db = await database();
    await readyP2Learner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const attempt = await examRepository.get(db, anna.userId, attemptId);
    const form = fake.examForm("P2", attempt?.version ?? 0);
    if (!form) throw new Error("no form");
    const debug = new Set(form.items.debug);
    await sit(db, attemptId, (id) => debug.has(id));
    const outcome = await getExamOutcome(anna, { db });
    expect(outcome).toMatchObject({ band: "P2", target: "P3", promoted: false });
    expect(outcome?.parts.map((part) => part.passed)).toEqual([true, true, false]);
    expect((await profileRepository.get(db, anna.userId))?.earnedBand).toBe("P2");
  }, 120_000);
});

describe("the P3 exam", () => {
  it("opens at the end of P3→P4 and, all right, promotes to P4, where the learner sees the level earned", async () => {
    const db = await database();
    await readyP3Learner(db);
    expect(await getExamStatus(anna, { db })).toMatchObject({ kind: "ready", band: "P3", intro: { target: "P4" } });
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const attempt = await examRepository.get(db, anna.userId, attemptId);
    expect(attempt).toMatchObject({ band: "P3" });
    const seen = await sit(db, attemptId);
    expect(seen).toHaveLength(18);
    const outcome = await getExamOutcome(anna, { db });
    // P4 has no lessons in the fake curriculum: the learner stays on P3→P4 with P4 earned.
    expect(outcome).toMatchObject({ attemptId, band: "P3", target: "P4", promoted: true, nextPathReady: false });
    expect(await profileRepository.get(db, anna.userId)).toMatchObject({ earnedBand: "P4", currentPath: "P3_P4" });
    expect(await getExamStatus(anna, { db })).toEqual({ kind: "passed", band: "P3", earned: "P4", completed: false });
  }, 120_000);

  it("with both bugs left in: not promoted, P3 stays the earned band", async () => {
    const db = await database();
    await readyP3Learner(db);
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    const attempt = await examRepository.get(db, anna.userId, attemptId);
    const form = fake.examForm("P3", attempt?.version ?? 0);
    if (!form) throw new Error("no form");
    const debug = new Set(form.items.debug);
    await sit(db, attemptId, (id) => debug.has(id));
    const outcome = await getExamOutcome(anna, { db });
    expect(outcome).toMatchObject({ band: "P3", target: "P4", promoted: false });
    expect(outcome?.parts.map((part) => part.passed)).toEqual([true, true, false]);
    expect((await profileRepository.get(db, anna.userId))?.earnedBand).toBe("P3");
  }, 120_000);
});
