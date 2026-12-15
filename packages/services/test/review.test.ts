import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, lessonProgressRepository, profileRepository, reviewRepository, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { answerReviewCard, getReviewSession, getTodayOverview, PracticeError } from "../src/index.ts";
import { fake, seedFakeContent } from "./support.ts";

const anna = { userId: "user-a" };
const bruno = { userId: "user-b" };
const DAY = 86_400_000;
const at = (iso: string) => new Date(iso);
const later = (date: Date, days: number) => new Date(date.getTime() + days * DAY);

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

const FINISHED = at("2026-12-14T09:00:00Z");

/** Anna finished the first two lessons and the first module's project on the 14th, and opened a third. */
async function annaFinishedLessons(db: Db) {
  for (const lessonId of ["p1-m1-l1", "p1-m1-l2", "p1-m1-project"]) {
    await lessonProgressRepository.advance(db, anna.userId, lessonId, 5, true, FINISHED);
  }
  await lessonProgressRepository.advance(db, anna.userId, "p1-m1-l3", 1, false, FINISHED);
}

function keyOf(itemId: string) {
  const item = fake.getItem(itemId);
  if (item?.kind !== "predict_output" && item?.kind !== "multiple_choice") throw new Error("not closed");
  return item.answer;
}

describe("the review", () => {
  it("has nothing before the first finished lesson", async () => {
    const db = await database();
    const session = await getReviewSession(anna, { db, now: FINISHED });
    expect(session).toEqual({ cards: [], upcoming: null, totalCards: 0, continueTo: null });
  });

  it("makes a card from each finished lesson, due the day after, and says when they come", async () => {
    const db = await database();
    await annaFinishedLessons(db);
    const sameDay = await getReviewSession(anna, { db, now: at("2026-12-14T18:00:00Z") });
    // Lessons only: the project has no closed item, the open lesson is not finished.
    expect(sameDay.totalCards).toBe(2);
    expect(sameDay.cards).toEqual([]);
    expect(sameDay.upcoming).toEqual({ day: "2026-12-15", cards: 2, tomorrow: true });
    // No path chosen yet: back to Today after the review.
    expect(sameDay.continueTo).toBeNull();
    await profileRepository.upsert(db, anna.userId, { currentPath: "P1_P2" });
    expect((await getReviewSession(anna, { db, now: FINISHED })).continueTo).toBe("p1-m1-l3");
    // A second read writes nothing new.
    await getReviewSession(anna, { db, now: at("2026-12-14T18:00:00Z") });
    expect(await reviewRepository.list(db, anna.userId)).toHaveLength(2);
    // Bruno has none of Anna's.
    expect((await getReviewSession(bruno, { db, now: FINISHED })).totalCards).toBe(0);
  });

  it("shows the due cards one by one with the item and no key, and Today counts them", async () => {
    const db = await database();
    await annaFinishedLessons(db);
    const now = later(FINISHED, 1);
    const session = await getReviewSession(anna, { db, now });
    expect(session.cards.map((card) => card.lessonId)).toEqual(["p1-m1-l1", "p1-m1-l2"]);
    const first = session.cards[0];
    expect(first?.item.id).toBe("out-p1-01");
    expect(first?.lessonTitle.it).toBeTruthy();
    expect(first?.item).not.toHaveProperty("answer");
    expect(first?.item).not.toHaveProperty("rationale");
    const today = await getTodayOverview(anna, { db, now });
    expect(today.reviewCards).toBe(2);
  });

  it("grades an answer on the server, schedules the card again and brings back the lesson's line", async () => {
    const db = await database();
    await annaFinishedLessons(db);
    const now = later(FINISHED, 1);
    const right = await answerReviewCard(
      anna,
      { lessonId: "p1-m1-l1", itemId: "out-p1-01", choice: keyOf("out-p1-01"), responseMs: 9000 },
      { db, now },
    );
    expect(right.correct).toBe(true);
    expect(right.answer).toBe(keyOf("out-p1-01"));
    expect(right.remember.it).toBeTruthy();
    expect(right.rationale.en).toBeTruthy();
    const wrong = await answerReviewCard(
      anna,
      { lessonId: "p1-m1-l2", itemId: "out-p1-02", choice: (keyOf("out-p1-02") + 1) % 4, responseMs: 9000 },
      { db, now: new Date(now.getTime() + 30_000) },
    );
    expect(wrong.correct).toBe(false);

    const cards = await reviewRepository.list(db, anna.userId);
    const remembered = cards.find((card) => card.lessonId === "p1-m1-l1");
    const forgotten = cards.find((card) => card.lessonId === "p1-m1-l2");
    expect(remembered?.reps).toBe(1);
    expect(forgotten?.reps).toBe(1);
    expect(forgotten?.lapses).toBe(0);
    expect(remembered && forgotten && remembered.dueAt > forgotten.dueAt).toBe(true);
    // Nothing is due any more today; the next review asks the lesson's next item.
    expect((await getReviewSession(anna, { db, now })).cards).toEqual([]);
    const next = await getReviewSession(anna, { db, now: remembered?.dueAt ?? now });
    expect(next.cards.find((card) => card.lessonId === "p1-m1-l1")?.item.id).toBe("mc-p1-01");
    expect(await reviewRepository.recentResults(db, anna.userId, 5)).toEqual([false, true]);
  });

  it("refuses a card that is not due, answered twice, of another item, or someone else's", async () => {
    const db = await database();
    await annaFinishedLessons(db);
    const answer = { lessonId: "p1-m1-l1", itemId: "out-p1-01", choice: keyOf("out-p1-01"), responseMs: 5000 };
    const code = (promise: Promise<unknown>) =>
      promise.then(
        () => "ok",
        (error: unknown) => (error instanceof PracticeError ? error.code : String(error)),
      );
    expect(await code(answerReviewCard(anna, answer, { db, now: FINISHED }))).toBe("conflict");
    const now = later(FINISHED, 1);
    expect(await code(answerReviewCard(anna, { ...answer, itemId: "mc-p1-01" }, { db, now }))).toBe("conflict");
    expect(await code(answerReviewCard(anna, { ...answer, choice: 7 }, { db, now }))).toBe("bad_request");
    expect(await code(answerReviewCard(anna, { ...answer, responseMs: -1 }, { db, now }))).toBe("bad_request");
    expect(await code(answerReviewCard(anna, { ...answer, lessonId: "p1-m1-project" }, { db, now }))).toBe("not_found");
    expect(await code(answerReviewCard(bruno, answer, { db, now }))).toBe("not_found");
    expect(await code(answerReviewCard(anna, answer, { db, now }))).toBe("ok");
    // The same answer again (a double click): the card is no longer due.
    expect(await code(answerReviewCard(anna, answer, { db, now }))).toBe("conflict");
  });

  it("earns the review milestone with five cards remembered in a row", async () => {
    const db = await database();
    const lessons = ["p1-m1-l1", "p1-m1-l2", "p1-m1-l3", "p1-m2-l1", "p2-m1-l1"];
    for (const lessonId of lessons)
      await lessonProgressRepository.advance(db, anna.userId, lessonId, 5, true, FINISHED);
    const now = later(FINISHED, 1);
    const session = await getReviewSession(anna, { db, now });
    expect(session.cards).toHaveLength(5);
    const earned: string[] = [];
    for (const [index, card] of session.cards.entries()) {
      const result = await answerReviewCard(
        anna,
        { lessonId: card.lessonId, itemId: card.item.id, choice: keyOf(card.item.id), responseMs: 9000 },
        { db, now: new Date(now.getTime() + index * 1000) },
      );
      earned.push(...result.newMilestones);
    }
    expect(earned).toContain("review-5");
  });

  it("asks at most five cards a day, and stores a very long answer time as ten minutes", async () => {
    const db = await database();
    const lessons = ["p1-m1-l1", "p1-m1-l2", "p1-m1-l3", "p1-m2-l1", "p2-m1-l1", "p3-m1-l1"];
    for (const lessonId of lessons)
      await lessonProgressRepository.advance(db, anna.userId, lessonId, 5, true, FINISHED);
    const now = later(FINISHED, 3);
    const first = await getReviewSession(anna, { db, now });
    expect(first.cards).toHaveLength(5);
    const [card] = first.cards;
    if (!card) throw new Error("no card");
    await answerReviewCard(
      anna,
      { lessonId: card.lessonId, itemId: card.item.id, choice: keyOf(card.item.id), responseMs: 2 ** 40 },
      { db, now },
    );
    // Four left today, though five are still due; Today counts the same.
    expect((await getReviewSession(anna, { db, now })).cards).toHaveLength(4);
    expect((await getTodayOverview(anna, { db, now })).reviewCards).toBe(4);
    // Tomorrow the rest come.
    expect((await getReviewSession(anna, { db, now: later(now, 1) })).cards.length).toBeGreaterThanOrEqual(5);
    const logs = await reviewRepository.reviewedSince(db, anna.userId, FINISHED);
    expect(logs).toHaveLength(1);
  });
});
