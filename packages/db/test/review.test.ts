import { describe, expect, it } from "vitest";
import { accountRepository, reviewRepository, withUser } from "../src/index.ts";
import { reviewCards, reviewLogs } from "../src/schema/review.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const at = (iso: string) => new Date(iso);

const memory = (reps: number, dueAt: Date) => ({
  fsrsState: 2 as const,
  stability: 3.2,
  difficulty: 5.1,
  dueAt,
  lastReviewAt: at("2026-12-15T09:00:00Z"),
  reps,
  lapses: 0,
  scheduledDays: 3,
  learningStep: 0,
});

const log = (correct: boolean, reviewedAt: Date) => ({
  itemId: "out-p1-01",
  reviewedAt,
  grade: correct ? ("good" as const) : ("again" as const),
  correct,
  responseMs: 8000,
  stateBefore: 0,
  elapsedDays: 0,
  stabilityBefore: 0,
  stabilityAfter: 3.2,
  difficultyAfter: 5.1,
  scheduledDays: 3,
});

describe("review cards", () => {
  it("adds one card per lesson: a second add keeps the first schedule", async () => {
    const { db } = await testDatabase();
    const added = await reviewRepository.add(db, USER_A, [
      { lessonId: "p1-m1-l2", dueAt: at("2026-12-16T09:00:00Z") },
      { lessonId: "p1-m1-l1", dueAt: at("2026-12-15T09:00:00Z") },
    ]);
    expect(added).toHaveLength(2);
    expect(
      await reviewRepository.add(db, USER_A, [{ lessonId: "p1-m1-l1", dueAt: at("2027-01-01T09:00:00Z") }]),
    ).toEqual([]);
    expect(await reviewRepository.add(db, USER_A, [])).toEqual([]);
    const cards = await reviewRepository.list(db, USER_A);
    expect(cards.map((card) => card.lessonId)).toEqual(["p1-m1-l1", "p1-m1-l2"]);
    expect(cards[0]).toMatchObject({ fsrsState: 0, reps: 0, dueAt: at("2026-12-15T09:00:00Z") });
  });

  it("saves a review once: a second answer graded against the same count writes nothing", async () => {
    const { db } = await testDatabase();
    await reviewRepository.add(db, USER_A, [{ lessonId: "p1-m1-l1", dueAt: at("2026-12-15T09:00:00Z") }]);
    const saved = await reviewRepository.saveReview(
      db,
      USER_A,
      "p1-m1-l1",
      0,
      memory(1, at("2026-12-18T09:00:00Z")),
      log(true, at("2026-12-15T09:00:00Z")),
    );
    expect(saved?.card).toMatchObject({ reps: 1, fsrsState: 2, dueAt: at("2026-12-18T09:00:00Z") });
    expect(saved?.log).toMatchObject({ lessonId: "p1-m1-l1", itemId: "out-p1-01", grade: "good", correct: true });
    expect(
      await reviewRepository.saveReview(
        db,
        USER_A,
        "p1-m1-l1",
        0,
        memory(1, at("2026-12-30T09:00:00Z")),
        log(false, at("2026-12-15T09:00:01Z")),
      ),
    ).toBeNull();
    expect(await reviewRepository.recentResults(db, USER_A, 10)).toEqual([true]);
    // A lesson with no card is not reviewed either.
    expect(
      await reviewRepository.saveReview(
        db,
        USER_A,
        "nope",
        0,
        memory(1, at("2026-12-18T09:00:00Z")),
        log(true, at("2026-12-15T09:00:00Z")),
      ),
    ).toBeNull();
  });

  it("reads the latest results first", async () => {
    const { db } = await testDatabase();
    await reviewRepository.add(db, USER_A, [{ lessonId: "p1-m1-l1", dueAt: at("2026-12-15T09:00:00Z") }]);
    const answers = [true, false, true];
    for (const [reps, correct] of answers.entries()) {
      await reviewRepository.saveReview(
        db,
        USER_A,
        "p1-m1-l1",
        reps,
        memory(reps + 1, at("2026-12-30T09:00:00Z")),
        log(correct, at(`2026-12-1${5 + reps}T09:00:00Z`)),
      );
    }
    expect(await reviewRepository.recentResults(db, USER_A, 2)).toEqual([true, false]);
    expect(await reviewRepository.reviewedSince(db, USER_A, at("2026-12-16T00:00:00Z"))).toEqual([
      at("2026-12-16T09:00:00Z"),
      at("2026-12-17T09:00:00Z"),
    ]);
    expect(await reviewRepository.reviewedSince(db, USER_B, at("2026-12-01T00:00:00Z"))).toEqual([]);
  });

  it("is isolated by row-level security, and the log is append-only", async () => {
    const { db } = await testDatabase();
    await reviewRepository.add(db, USER_A, [{ lessonId: "p1-m1-l1", dueAt: at("2026-12-15T09:00:00Z") }]);
    await reviewRepository.saveReview(
      db,
      USER_A,
      "p1-m1-l1",
      0,
      memory(1, at("2026-12-18T09:00:00Z")),
      log(true, at("2026-12-15T09:00:00Z")),
    );
    expect(await reviewRepository.list(db, USER_B)).toEqual([]);
    expect(await reviewRepository.recentResults(db, USER_B, 5)).toEqual([]);
    // Bruno cannot review Anna's card…
    expect(
      await reviewRepository.saveReview(
        db,
        USER_B,
        "p1-m1-l1",
        1,
        memory(2, at("2026-12-30T09:00:00Z")),
        log(true, at("2026-12-18T09:00:00Z")),
      ),
    ).toBeNull();
    // …nor see or write her rows with no where clause.
    expect(await withUser(db, USER_B, (tx) => tx.select().from(reviewCards))).toEqual([]);
    expect(await withUser(db, USER_B, (tx) => tx.select().from(reviewLogs))).toEqual([]);
    await expect(
      withUser(db, USER_B, (tx) =>
        tx.insert(reviewCards).values({ userId: USER_A, lessonId: "p1-m1-l2", dueAt: at("2026-12-15T09:00:00Z") }),
      ),
    ).rejects.toThrow();
    // The app never deletes a card, and never edits or deletes a log row.
    await expect(withUser(db, USER_A, (tx) => tx.delete(reviewCards))).rejects.toThrow();
    await expect(withUser(db, USER_A, (tx) => tx.update(reviewLogs).set({ correct: false }))).rejects.toThrow();
    await expect(withUser(db, USER_A, (tx) => tx.delete(reviewLogs))).rejects.toThrow();
  });

  it("goes into the data export", async () => {
    const { db } = await testDatabase();
    await reviewRepository.add(db, USER_A, [{ lessonId: "p1-m1-l1", dueAt: at("2026-12-15T09:00:00Z") }]);
    const exported = await accountRepository.exportForUser(db, USER_A);
    expect(exported?.data.review_cards).toHaveLength(1);
    expect(exported?.data.review_logs).toEqual([]);
  });
});
