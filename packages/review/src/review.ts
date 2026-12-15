import { codeLines, itemFor, type ReviewCardRecord, type ReviewCurriculum } from "./cards.ts";
import { gradeAnswer } from "./grading.ts";
import { type FsrsMemory, type FsrsReviewLog, type SchedulerOptions, scheduleReview } from "./scheduler.ts";

/** FSRS stability, in days, from which a lesson counts as learned (as in Fluently). */
export const LEARNED_STABILITY_DAYS = 7;

export type AnswerInput = {
  /** The item the page showed: it must be the one the card asks now (an old tab sees a conflict). */
  itemId: string;
  /** The option picked, 0–3. */
  choice: number;
  /** Time from the card on screen to the answer. */
  responseMs: number;
};

export type AppliedReview = {
  correct: boolean;
  /** The right option, for the feedback. */
  answer: number;
  log: FsrsReviewLog;
  /** The card's memory after the review, to save. */
  memory: FsrsMemory;
};

/** Why an answer cannot be applied: the card asks another item now, or the choice is not an option. */
export class ReviewAnswerError extends Error {
  override name = "ReviewAnswerError";
  constructor(
    readonly code: "stale_item" | "bad_choice",
    message: string,
  ) {
    super(message);
  }
}

/** Grades an answer from correctness and time, and schedules the card with FSRS. Pure. */
export async function applyAnswer(
  curriculum: ReviewCurriculum,
  card: ReviewCardRecord,
  input: AnswerInput,
  now: Date,
  options: SchedulerOptions = {},
): Promise<AppliedReview> {
  const item = itemFor(curriculum, card);
  if (!item || item.id !== input.itemId) throw new ReviewAnswerError("stale_item", "the card asks another item now");
  if (!Number.isInteger(input.choice) || input.choice < 0 || input.choice >= item.options.length) {
    throw new ReviewAnswerError("bad_choice", "choice out of range");
  }
  const correct = input.choice === item.answer;
  const grade = gradeAnswer({ correct, responseMs: input.responseMs, codeLines: codeLines(item) });
  const { memory, log } = await scheduleReview(card.memory, grade, now, options);
  return { correct, answer: item.answer, log, memory };
}

/** Learned: reviewed, with a stability of at least a week. */
export function isLearned(card: Pick<ReviewCardRecord, "memory">): boolean {
  return card.memory.state !== 0 && card.memory.stability >= LEARNED_STABILITY_DAYS;
}
