import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, placementRepository, profileRepository, schema } from "@pylab/db";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  answerPlacement,
  getPlacementOutcome,
  getPlacementStatus,
  getPlacementView,
  getProfile,
  memoryAnalytics,
  type PlacementAnswer,
  PracticeError,
  placementBand,
  placementEstimate,
  setAnalyticsAdapter,
  startPlacement,
  startPlacementPath,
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
afterEach(() => {
  setAnalyticsAdapter(undefined);
  vi.restoreAllMocks();
});

/** The right answer to an item, as the learner would give it. */
function rightAnswer(attemptId: string, itemId: string): PlacementAnswer {
  const item = fake.getPlacementItem(itemId);
  if (!item) throw new Error(itemId);
  if ("answer" in item) return { attemptId, itemId, kind: "choice", choice: item.answer };
  return { attemptId, itemId, kind: "code", code: item.solution };
}

describe("the placement test", () => {
  it("serves items with no key, no solution and no hidden test", async () => {
    const db = await database();
    expect(await getPlacementView(anna, { db })).toEqual({ kind: "none" });
    await startPlacement(anna, { db });
    const view = await getPlacementView(anna, { db });
    if (view.kind !== "item") throw new Error("no item");
    expect(view).toMatchObject({ skill: "concepts", number: 1, section: 1, sections: 4 });
    const sent = JSON.stringify(view);
    expect(sent).not.toMatch(/"answer"|"solution"|"rationale"|"hidden"/);
  });

  it("pauses by leaving and resumes on the same item; a second start is the same attempt", async () => {
    const db = await database();
    const { attemptId } = await startPlacement(anna, { db });
    const first = await getPlacementView(anna, { db });
    if (first.kind !== "item") throw new Error("no item");
    await answerPlacement(anna, rightAnswer(attemptId, first.item.id), options(db));
    const next = await getPlacementView(anna, { db });
    expect(await getPlacementView(anna, { db })).toEqual(next);
    expect((await startPlacement(anna, { db })).attemptId).toBe(attemptId);
    expect(await getPlacementStatus(anna, { db })).toMatchObject({ open: true, attemptId, answered: 1 });
    expect(await getPlacementStatus(bruno, { db })).toEqual({ open: false });
  });

  it("refuses an answer to any other item, from another learner, or out of range", async () => {
    const db = await database();
    const { attemptId } = await startPlacement(anna, { db });
    const view = await getPlacementView(anna, { db });
    if (view.kind !== "item") throw new Error("no item");
    const refused = (promise: Promise<unknown>, code: string) =>
      expect(promise).rejects.toSatisfy((error) => error instanceof PracticeError && error.code === code);
    await refused(answerPlacement(anna, { attemptId, itemId: "mc-p5-104", kind: "skip" }, options(db)), "conflict");
    await refused(
      answerPlacement(anna, { attemptId, itemId: view.item.id, kind: "choice", choice: 9 }, options(db)),
      "bad_request",
    );
    await refused(
      answerPlacement(anna, { attemptId, itemId: view.item.id, kind: "code", code: "x" }, options(db)),
      "bad_request",
    );
    await refused(answerPlacement(bruno, rightAnswer(attemptId, view.item.id), options(db)), "not_found");
    // Twice the same answer (a double click): the second is stale.
    await answerPlacement(anna, rightAnswer(attemptId, view.item.id), options(db));
    await refused(answerPlacement(anna, rightAnswer(attemptId, view.item.id), options(db)), "conflict");
  });

  it("runs four sections to the end: all right lands in P5, code graded on the server with its hidden tests", async () => {
    const db = await database();
    const { attemptId } = await startPlacement(anna, { db });
    const skills: string[] = [];
    for (;;) {
      const view = await getPlacementView(anna, { db });
      if (view.kind !== "item") break;
      skills.push(view.skill);
      const { done } = await answerPlacement(anna, rightAnswer(attemptId, view.item.id), options(db));
      if (done) break;
    }
    expect([...new Set(skills)]).toEqual(["concepts", "read_code", "debug", "write_code"]);
    for (const skill of new Set(skills)) {
      const count = skills.filter((entry) => entry === skill).length;
      expect(count).toBeGreaterThanOrEqual(6);
      expect(count).toBeLessThanOrEqual(10);
    }
    expect(await getPlacementView(anna, { db })).toEqual({ kind: "none" });
    expect(await getPlacementStatus(anna, { db })).toEqual({ open: false });
    const estimate = await placementEstimate(anna, attemptId, { db });
    expect(estimate.overall.band).toBe("P5");
    expect(estimate.complete).toBe(true);
  }, 120_000);

  it("'I don't know' is a wrong answer, and a wrong program fails on the server", async () => {
    const db = await database();
    const { attemptId } = await startPlacement(anna, { db });
    for (;;) {
      const view = await getPlacementView(anna, { db });
      if (view.kind !== "item") break;
      const answer: PlacementAnswer =
        view.item.kind === "multiple_choice" || view.item.kind === "predict_output"
          ? { attemptId, itemId: view.item.id, kind: "skip" }
          : { attemptId, itemId: view.item.id, kind: "code", code: "print('nope')" };
      if ((await answerPlacement(anna, answer, options(db))).done) break;
    }
    const estimate = await placementEstimate(anna, attemptId, { db });
    expect(estimate.overall.band).toBe("P1");
  }, 120_000);

  it("finishes an attempt whose last answer was stored but whose finish was lost", async () => {
    const db = await database();
    const { attemptId } = await startPlacement(anna, { db });
    // The finish fails after the last answer is stored (a timeout between the two writes).
    vi.spyOn(placementRepository, "finish").mockResolvedValueOnce(undefined as never);
    for (;;) {
      const view = await getPlacementView(anna, { db });
      if (view.kind !== "item") break;
      const answer: PlacementAnswer =
        view.item.kind === "multiple_choice" || view.item.kind === "predict_output"
          ? { attemptId, itemId: view.item.id, kind: "skip" }
          : { attemptId, itemId: view.item.id, kind: "code", code: "print('nope')" };
      if ((await answerPlacement(anna, answer, options(db))).done) break;
    }
    expect(await placementRepository.open(db, anna.userId)).not.toBeNull();
    // The next visit finishes it: no test to resume, and a new one can start.
    expect(await getPlacementStatus(anna, { db })).toEqual({ open: false });
    expect(await placementRepository.open(db, anna.userId)).toBeNull();
    const again = await startPlacement(anna, { db });
    expect(again.attemptId).not.toBe(attemptId);
  }, 120_000);

  it("ends with the band on the profile, placement_completed once, and the result with its path (B4)", async () => {
    const db = await database();
    expect(await getPlacementOutcome(anna, { db })).toBeNull();
    const { attemptId } = await startPlacement(anna, { db });
    for (;;) {
      const view = await getPlacementView(anna, { db });
      if (view.kind !== "item") break;
      const answer: PlacementAnswer =
        view.item.kind === "multiple_choice" || view.item.kind === "predict_output"
          ? { attemptId, itemId: view.item.id, kind: "skip" }
          : { attemptId, itemId: view.item.id, kind: "code", code: "print('nope')" };
      if ((await answerPlacement(anna, answer, { ...options(db), locale: "it" })).done) break;
    }
    expect((await getProfile(anna, { db }))?.overallBand).toBe("P1");
    const completed = analytics.events.filter((event) => event.event === "placement_completed");
    expect(completed).toHaveLength(1);
    expect(completed[0]?.properties).toMatchObject({
      overall: "P1",
      skills: { concepts: "P1", read_code: "P1", debug: "P1", write_code: "P1" },
      locale: "it",
    });
    // Reading the result again sends nothing more.
    const outcome = await getPlacementOutcome(anna, { db });
    expect(analytics.events.filter((event) => event.event === "placement_completed")).toHaveLength(1);
    expect(outcome).toMatchObject({
      attemptId,
      overall: { band: "P1" },
      path: "P1_P2",
      pathReady: true,
      currentPath: null,
    });
    expect(await getPlacementOutcome(bruno, { db })).toBeNull();
    await expect(startPlacementPath(anna, crypto.randomUUID(), { db })).rejects.toBeInstanceOf(PracticeError);
    expect(await startPlacementPath(anna, attemptId, { db })).toBe("P1_P2");
    expect((await getProfile(anna, { db }))?.currentPath).toBe("P1_P2");
    await expect(startPlacementPath(bruno, attemptId, { db })).rejects.toBeInstanceOf(PracticeError);
    // A retake under way: the old result says so (Today offers to resume it).
    await startPlacement(anna, { db });
    expect(await getPlacementOutcome(anna, { db })).toMatchObject({ attemptId, retakeOpen: true });
  }, 120_000);

  it("points a strong result to its path, and starts the nearest path with lessons while that path has none yet", async () => {
    const db = await database();
    const { attemptId } = await startPlacement(anna, { db });
    for (;;) {
      const view = await getPlacementView(anna, { db });
      if (view.kind !== "item") break;
      if ((await answerPlacement(anna, rightAnswer(attemptId, view.item.id), options(db))).done) break;
    }
    const outcome = await getPlacementOutcome(anna, { db });
    expect(outcome).toMatchObject({ overall: { band: "P5" }, path: "P5_TOP", pathReady: false, startPath: "P3_P4" });
    expect((await getProfile(anna, { db }))?.overallBand).toBe("P5");
    expect(await startPlacementPath(anna, attemptId, { db })).toBe("P3_P4");
    expect((await getProfile(anna, { db }))?.currentPath).toBe("P3_P4");
  }, 120_000);

  it("a retake never lowers the level earned by exam, and keeps every estimate (US-6)", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { overallBand: "P2", earnedBand: "P2", currentPath: "P2_P3" });
    const { attemptId } = await startPlacement(anna, { db });
    for (;;) {
      const view = await getPlacementView(anna, { db });
      if (view.kind !== "item") break;
      const answer: PlacementAnswer =
        view.item.kind === "multiple_choice" || view.item.kind === "predict_output"
          ? { attemptId, itemId: view.item.id, kind: "skip" }
          : { attemptId, itemId: view.item.id, kind: "code", code: "print('nope')" };
      if ((await answerPlacement(anna, answer, options(db))).done) break;
    }
    // The estimate says P1; the profile keeps the P2 earned by exam, and the path does not point below it.
    const profile = await getProfile(anna, { db });
    expect(profile).toMatchObject({ overallBand: "P2", earnedBand: "P2", currentPath: "P2_P3" });
    const outcome = await getPlacementOutcome(anna, { db });
    expect(outcome).toMatchObject({ overall: { band: "P1" }, path: "P2_P3", earnedBand: "P2", currentPath: "P2_P3" });
    expect(await startPlacementPath(anna, attemptId, { db })).toBe("P2_P3");
    // A second test: both estimates stay, the first one included.
    await startPlacement(anna, { db });
    expect(await getPlacementOutcome(anna, { db })).toMatchObject({ attemptId, retakeOpen: true });
    expect(placementBand("P1", "P3")).toBe("P3");
    expect(placementBand("P4", "P3")).toBe("P4");
    expect(placementBand("P2", null)).toBe("P2");
  }, 120_000);
});
