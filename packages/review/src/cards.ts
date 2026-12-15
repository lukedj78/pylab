import type { Curriculum, Item, MultipleChoiceItem, PredictOutputItem } from "@pylab/curriculum";
import { type FsrsMemory, newMemory } from "./scheduler.ts";

/**
 * The review cards (PRD US-11: concepts and snippets back at the right time). A card is born from a finished lesson,
 * one per lesson: its FSRS memory is the memory of that lesson's concept. Each review asks one of the lesson's closed
 * items (predict the output, multiple choice: two minutes are not enough to write code), turning to the next one at
 * every review, so the same concept is met through different snippets. The feedback brings back the lesson's
 * "remember" line. A module's mini-project has no closed item and no card.
 */

/** A card as the logic sees it: what review_cards stores, without the owner. */
export type ReviewCardRecord = {
  lessonId: string;
  memory: FsrsMemory;
  createdAt: Date;
};

export type ReviewItem = PredictOutputItem | MultipleChoiceItem;

/** A new card is first asked the day after the lesson: asking it the same day would test short-term memory. */
export const FIRST_REVIEW_AFTER_DAYS = 1;

const DAY_MS = 86_400_000;

/** What the review reads from the curriculum: lessons and practice items. */
export type ReviewCurriculum = Pick<Curriculum, "getItem" | "getLesson">;

const isReviewItem = (item: Item | undefined): item is ReviewItem =>
  item?.kind === "predict_output" || item?.kind === "multiple_choice";

/** The closed items of a lesson a review can ask, the check's first (they were asked once only), then the practice's. */
export function reviewItems(curriculum: ReviewCurriculum, lessonId: string): ReviewItem[] {
  const lesson = curriculum.getLesson(lessonId);
  if (!lesson || !("practice" in lesson)) return [];
  return [...lesson.check, ...lesson.practice].map((id) => curriculum.getItem(id)).filter(isReviewItem);
}

/** Whether a finished lesson gets a card: a lesson (not a project) with at least one closed item. */
export function isReviewable(curriculum: ReviewCurriculum, lessonId: string): boolean {
  return reviewItems(curriculum, lessonId).length > 0;
}

/** The fields of a new card for a lesson finished at `completedAt`, ready to insert. */
export function newCard(lessonId: string, completedAt: Date): { lessonId: string; memory: FsrsMemory } {
  return { lessonId, memory: newMemory(new Date(completedAt.getTime() + FIRST_REVIEW_AFTER_DAYS * DAY_MS)) };
}

/** The item the card asks now: the lesson's closed items in turn, one more at every review. */
export function itemFor(
  curriculum: ReviewCurriculum,
  card: Pick<ReviewCardRecord, "lessonId" | "memory">,
): ReviewItem | null {
  const items = reviewItems(curriculum, card.lessonId);
  return items[card.memory.reps % items.length] ?? null;
}

/** Due now: the card's next review is not in the future. */
export function isDue(card: Pick<ReviewCardRecord, "memory">, now: Date): boolean {
  return card.memory.dueAt.getTime() <= now.getTime();
}

/** Lines of code the learner reads before answering (a multiple-choice item may have none). */
export function codeLines(item: ReviewItem): number {
  return item.code ? item.code.split("\n").filter((line) => line.trim()).length : 0;
}
