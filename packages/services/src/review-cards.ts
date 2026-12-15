import type { Curriculum } from "@pylab/curriculum";
import { type Db, type LessonProgressRow, type ReviewCardRow, reviewRepository } from "@pylab/db";
import { dayOf, type ReviewCard, reviewMix } from "@pylab/progress-policy";
import { type FsrsMemory, isReviewable, itemFor, newCard, type ReviewCardRecord } from "@pylab/review";

/**
 * The learner's review cards, read from the database with any card still missing added first: a card is born from
 * every finished lesson that has closed items (PRD US-11, @pylab/review). Adding them here, where Today and the review
 * page read them, also covers the lessons finished before the review existed. Only the missing ones are written, so a
 * read with nothing new writes nothing.
 */
export async function loadReviewCards(
  curriculum: Curriculum,
  db: Db,
  userId: string,
  lessons: readonly Pick<LessonProgressRow, "lessonId" | "completedAt">[],
): Promise<ReviewCardRow[]> {
  const cards = await reviewRepository.list(db, userId);
  const have = new Set(cards.map((card) => card.lessonId));
  const missing = lessons.flatMap((lesson) =>
    lesson.completedAt && !have.has(lesson.lessonId) && isReviewable(curriculum, lesson.lessonId)
      ? [newCard(lesson.lessonId, lesson.completedAt)]
      : [],
  );
  if (missing.length === 0) return cards;
  await reviewRepository.add(
    db,
    userId,
    missing.map((card) => ({ lessonId: card.lessonId, dueAt: card.memory.dueAt })),
  );
  return reviewRepository.list(db, userId);
}

/** A stored card as @pylab/review reads it. */
export function cardRecord(row: ReviewCardRow): ReviewCardRecord {
  return {
    lessonId: row.lessonId,
    createdAt: row.createdAt,
    memory: {
      state: row.fsrsState as FsrsMemory["state"],
      stability: row.stability,
      difficulty: row.difficulty,
      dueAt: row.dueAt,
      lastReviewAt: row.lastReviewAt,
      reps: row.reps,
      lapses: row.lapses,
      scheduledDays: row.scheduledDays,
      learningStep: row.learningStep,
    },
  };
}

/**
 * The cards of today's review, in order: the policy's mix of the due cards that can be asked (a card whose lesson or
 * items left the curriculum is skipped), less the cards already reviewed today. Today counts these and the review page
 * shows these, so "review first" never leads to an empty review.
 */
export async function todaysReview(
  curriculum: Curriculum,
  db: Db,
  userId: string,
  rows: readonly ReviewCardRow[],
  now: Date,
  timeZone: string,
): Promise<ReviewCard[]> {
  const askable = rows.filter((row) => itemFor(curriculum, cardRecord(row)) !== null);
  // Two days back covers the start of today in any time zone; the day itself is the learner's.
  const answered = await reviewRepository.reviewedSince(db, userId, new Date(now.getTime() - 2 * 86_400_000));
  const today = dayOf(now, timeZone);
  const reviewedToday = answered.filter((at) => dayOf(at, timeZone) === today).length;
  return reviewMix(curriculum, askable, now, reviewedToday);
}
