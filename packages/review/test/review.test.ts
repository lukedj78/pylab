import { fakeCurriculum } from "@pylab/curriculum/testing";
import { describe, expect, it } from "vitest";
import {
  applyAnswer,
  codeLines,
  FIRST_REVIEW_AFTER_DAYS,
  type FsrsMemory,
  gradeAnswer,
  isDue,
  isLearned,
  isReviewable,
  itemFor,
  newCard,
  newMemory,
  ReviewAnswerError,
  type ReviewCardRecord,
  type ReviewGrade,
  reviewItems,
  scheduleReview,
  timeThresholds,
} from "../src/index.ts";

const curriculum = fakeCurriculum();
const { getItem, getLesson } = curriculum;

const NOW = new Date("2026-12-10T08:00:00Z");
const DAY = 86_400_000;
const daysFrom = (date: Date, days: number) => new Date(date.getTime() + days * DAY);

/** A lesson with two closed items in practice (out-p1-01, mc-p1-01) and a fix-the-bug check. */
const LESSON = "p1-m1-l1";

function card(memory: Partial<FsrsMemory> = {}, lessonId = LESSON): ReviewCardRecord {
  return { lessonId, memory: { ...newMemory(NOW), ...memory }, createdAt: NOW };
}

/** Reviews a new card with these grades, one review on each due date. Returns the intervals in days. */
async function intervals(grades: readonly ReviewGrade[]): Promise<number[]> {
  let memory = newMemory(NOW);
  let now = NOW;
  const out: number[] = [];
  for (const grade of grades) {
    const next = await scheduleReview(memory, grade, now);
    out.push(Math.round((next.memory.dueAt.getTime() - now.getTime()) / DAY));
    memory = next.memory;
    now = next.memory.dueAt;
  }
  return out;
}

describe("the FSRS schedule", () => {
  it("first asks a new card the day after the lesson", () => {
    const fresh = newCard(LESSON, NOW);
    expect(fresh.memory.state).toBe(0);
    expect(fresh.memory.dueAt).toEqual(daysFrom(NOW, FIRST_REVIEW_AFTER_DAYS));
    expect(isDue(fresh, NOW)).toBe(false);
    expect(isDue(fresh, daysFrom(NOW, 1))).toBe(true);
  });

  it("spaces a remembered card further apart at every review", async () => {
    const days = await intervals(["good", "good", "good", "good"]);
    expect(days[0]).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < days.length; i += 1) expect(days[i]).toBeGreaterThan(days[i - 1] as number);
    // A month or more by the fourth recall, at 90% retention.
    expect(days[3]).toBeGreaterThanOrEqual(30);
  });

  it("orders the first interval by grade: again < hard < good < easy, and never the same day", async () => {
    const first = await Promise.all(
      (["again", "hard", "good", "easy"] as const).map(async (grade) => (await intervals([grade]))[0] as number),
    );
    expect(first[0]).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < first.length; i += 1) expect(first[i]).toBeGreaterThan(first[i - 1] as number);
  });

  it("is deterministic: the same answers on the same days give the same schedule", async () => {
    expect(await intervals(["good", "again", "good", "easy"])).toEqual(
      await intervals(["good", "again", "good", "easy"]),
    );
  });

  it("brings a forgotten card back soon and counts the lapse", async () => {
    const learned = await scheduleReview(newMemory(NOW), "good", NOW);
    const second = await scheduleReview(learned.memory, "good", learned.memory.dueAt);
    const forgotten = await scheduleReview(second.memory, "again", second.memory.dueAt);
    expect(second.memory.state).toBe(2);
    expect(forgotten.memory.lapses).toBe(1);
    // No same-day relearning steps: the card stays in review, on a much shorter interval.
    expect(forgotten.memory.state).toBe(2);
    expect(forgotten.memory.stability).toBeLessThan(second.memory.stability);
    expect(forgotten.memory.dueAt.getTime() - second.memory.dueAt.getTime()).toBeLessThan(
      second.memory.dueAt.getTime() - learned.memory.dueAt.getTime(),
    );
  });

  it("logs what the review changed, without touching the input", async () => {
    const before = newMemory(NOW);
    const copy = structuredClone(before);
    const first = await scheduleReview(before, "good", NOW);
    expect(before).toEqual(copy);
    expect(first.log).toMatchObject({ grade: "good", stateBefore: 0, stabilityBefore: 0, elapsedDays: 0 });
    expect(first.log.stabilityAfter).toBe(first.memory.stability);
    expect(first.log.dueAt).toEqual(first.memory.dueAt);
    expect(first.memory.lastReviewAt).toEqual(NOW);
    const later = daysFrom(first.memory.dueAt, 2);
    const second = await scheduleReview(first.memory, "hard", later);
    expect(second.log.elapsedDays).toBe(Math.floor((later.getTime() - NOW.getTime()) / DAY));
    expect(second.log.stateBefore).toBe(first.memory.state);
  });

  it("asks sooner when a higher retention is wanted", async () => {
    const first = await scheduleReview(newMemory(NOW), "good", NOW);
    const at90 = await scheduleReview(first.memory, "good", first.memory.dueAt);
    const at97 = await scheduleReview(first.memory, "good", first.memory.dueAt, { desiredRetention: 0.97 });
    expect(at97.memory.scheduledDays).toBeLessThan(at90.memory.scheduledDays);
  });
});

describe("automatic grading", () => {
  it("never asks the learner to rate: wrong is again, then easy, good or hard by time", () => {
    const { fastMs, slowMs } = timeThresholds(2);
    expect(gradeAnswer({ correct: false, responseMs: 1000, codeLines: 2 })).toBe("again");
    expect(gradeAnswer({ correct: true, responseMs: fastMs, codeLines: 2 })).toBe("easy");
    expect(gradeAnswer({ correct: true, responseMs: fastMs + 1, codeLines: 2 })).toBe("good");
    expect(gradeAnswer({ correct: true, responseMs: slowMs, codeLines: 2 })).toBe("good");
    expect(gradeAnswer({ correct: true, responseMs: slowMs + 1, codeLines: 2 })).toBe("hard");
    expect(gradeAnswer({ correct: true, responseMs: -5, codeLines: 0 })).toBe("easy");
  });

  it("gives more time for more code to read", () => {
    expect(timeThresholds(6).fastMs).toBeGreaterThan(timeThresholds(1).fastMs);
    expect(timeThresholds(6).slowMs).toBeGreaterThan(timeThresholds(1).slowMs);
    expect(timeThresholds(-3)).toEqual(timeThresholds(0));
  });
});

describe("cards from finished lessons", () => {
  it("asks only the lesson's closed items, the check's first", () => {
    expect(reviewItems(curriculum, LESSON).map((item) => item.id)).toEqual(["out-p1-01", "mc-p1-01"]);
    for (const step of ["p1-m1-l2", "p1-m1-l3", "p2-m1-l1"]) {
      const items = reviewItems(curriculum, step);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) expect(["predict_output", "multiple_choice"]).toContain(item.kind);
    }
    const withClosedCheck = "p1-m2-l1";
    expect(reviewItems(curriculum, withClosedCheck)[0]?.id).toBe(getLessonCheck(withClosedCheck));
  });

  it("has no card for a module's mini-project or an unknown lesson", () => {
    expect(isReviewable(curriculum, LESSON)).toBe(true);
    expect(isReviewable(curriculum, "p1-m1-project")).toBe(false);
    expect(isReviewable(curriculum, "nope")).toBe(false);
    expect(itemFor(curriculum, card({}, "nope"))).toBeNull();
  });

  it("turns to the next item at every review", () => {
    expect(itemFor(curriculum, card({ reps: 0 }))?.id).toBe("out-p1-01");
    expect(itemFor(curriculum, card({ reps: 1 }))?.id).toBe("mc-p1-01");
    expect(itemFor(curriculum, card({ reps: 2 }))?.id).toBe("out-p1-01");
  });

  it("counts the lines of code to read", () => {
    const item = itemFor(curriculum, card());
    expect(item && codeLines(item)).toBeGreaterThan(0);
    const noCode = reviewItems(curriculum, LESSON).find((entry) => entry.kind === "multiple_choice" && !entry.code);
    if (noCode) expect(codeLines(noCode)).toBe(0);
  });
});

describe("answering a card", () => {
  const item = getItem("out-p1-01");
  if (item?.kind !== "predict_output") throw new Error("fixture changed");

  it("grades the answer and schedules the card", async () => {
    const due = card({ dueAt: NOW });
    const right = await applyAnswer(curriculum, due, { itemId: item.id, choice: item.answer, responseMs: 8000 }, NOW);
    expect(right).toMatchObject({ correct: true, answer: item.answer });
    expect(right.log.grade).toBe("good");
    expect(right.memory.reps).toBe(1);
    expect(right.memory.dueAt.getTime()).toBeGreaterThan(NOW.getTime());

    const wrongChoice = (item.answer + 1) % 4;
    const wrong = await applyAnswer(curriculum, due, { itemId: item.id, choice: wrongChoice, responseMs: 8000 }, NOW);
    expect(wrong.correct).toBe(false);
    expect(wrong.log.grade).toBe("again");
    expect(wrong.memory.dueAt.getTime()).toBeLessThan(right.memory.dueAt.getTime());
  });

  it("refuses an item the card does not ask now, and a choice that is not an option", async () => {
    const due = card({ dueAt: NOW });
    await expect(
      applyAnswer(curriculum, due, { itemId: "mc-p1-01", choice: 0, responseMs: 1 }, NOW),
    ).rejects.toMatchObject({
      code: "stale_item",
    });
    await expect(
      applyAnswer(curriculum, due, { itemId: item.id, choice: 4, responseMs: 1 }, NOW),
    ).rejects.toBeInstanceOf(ReviewAnswerError);
    await expect(
      applyAnswer(curriculum, due, { itemId: item.id, choice: 0.5, responseMs: 1 }, NOW),
    ).rejects.toMatchObject({
      code: "bad_choice",
    });
  });

  it("counts a lesson as learned from a week of stability", () => {
    expect(isLearned(card())).toBe(false);
    expect(isLearned(card({ state: 2, stability: 6.9 }))).toBe(false);
    expect(isLearned(card({ state: 2, stability: 7 }))).toBe(true);
  });
});

function getLessonCheck(lessonId: string): string | undefined {
  const lesson = getLesson(lessonId);
  if (!lesson || !("check" in lesson)) return undefined;
  return lesson.check.find((id) => {
    const kind = getItem(id)?.kind;
    return kind === "predict_output" || kind === "multiple_choice";
  });
}
