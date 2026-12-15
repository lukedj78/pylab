import type { Localized } from "@pylab/curriculum";
import { getDb, lessonProgressRepository, profileRepository, reviewRepository } from "@pylab/db";
import { type Day, dayOf, nextStep, upcomingReview } from "@pylab/progress-policy";
import { applyAnswer, itemFor, ReviewAnswerError, reviewItems } from "@pylab/review";
import { loadCurriculum } from "./content.ts";
import type { Learner } from "./learner.ts";
import { earnMilestones } from "./milestones.ts";
import { type ClientItem, clientItem, DEFAULT_TIME_ZONE, PracticeError, type PracticeOptions } from "./practice.ts";
import { cardRecord, loadReviewCards, todaysReview } from "./review-cards.ts";

/**
 * The review (PRD US-11, board C6): the cards FSRS says are due, one at a time, at most five in about two minutes.
 * A card asks one closed item of a finished lesson; the key stays on the server, and the answer brings back the
 * lesson's "remember" line. The schedule is @pylab/review's, which cards open a session is @pylab/progress-policy's.
 */

/** One card as the browser sees it: the lesson and the item to answer, never the key. */
export interface ReviewPrompt {
  readonly lessonId: string;
  readonly lessonTitle: Localized;
  readonly item: Extract<ClientItem, { kind: "multiple_choice" | "predict_output" }>;
}

export interface ReviewSession {
  /** The cards of this run, in order; empty when nothing is due (C6-empty). */
  readonly cards: readonly ReviewPrompt[];
  /** When the next cards come and how many (C6-empty), or null when there is none to come. */
  readonly upcoming: { readonly day: Day; readonly cards: number; readonly tomorrow: boolean } | null;
  /** How many cards the learner has in all (none before the first finished lesson). */
  readonly totalCards: number;
  /** The lesson the session goes on with after the review ("Continue the lesson"), or null (back to Today). */
  readonly continueTo: string | null;
}

const DAY_MS = 86_400_000;
/** Longer than any thinking time: graded hard all the same (see @pylab/review TIME), and stored as this. */
export const MAX_RESPONSE_MS = 10 * 60_000;

/** The review run the page opens with. */
export async function getReviewSession(learner: Learner, options: PracticeOptions = {}): Promise<ReviewSession> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
  const curriculum = await loadCurriculum({ ...options, db });
  const [lessons, profile] = await Promise.all([
    lessonProgressRepository.list(db, learner.userId),
    profileRepository.get(db, learner.userId),
  ]);
  const rows = await loadReviewCards(curriculum, db, learner.userId, lessons);
  const next = profile?.currentPath ? nextStep(curriculum, profile.currentPath, lessons) : null;
  const byLesson = new Map(rows.map((row) => [row.lessonId, row]));
  const cards = (await todaysReview(curriculum, db, learner.userId, rows, now, timeZone)).flatMap(({ lessonId }) => {
    const row = byLesson.get(lessonId);
    const lesson = curriculum.getLesson(lessonId);
    const item = row ? itemFor(curriculum, cardRecord(row)) : null;
    if (!lesson || !item) return [];
    return [{ lessonId, lessonTitle: lesson.title, item: clientItem(item) as ReviewPrompt["item"] }];
  });
  const upcoming = upcomingReview(
    curriculum,
    rows.map((row) => ({ lessonId: row.lessonId, dueAt: row.dueAt })),
    now,
    timeZone,
  );
  const tomorrow = dayOf(new Date(now.getTime() + DAY_MS), timeZone);
  return {
    cards,
    upcoming: upcoming ? { ...upcoming, tomorrow: upcoming.day === tomorrow } : null,
    totalCards: rows.length,
    continueTo: next?.kind === "lesson" ? next.place.step.id : null,
  };
}

export interface ReviewAnswer {
  readonly correct: boolean;
  /** The right option. */
  readonly answer: number;
  readonly rationale: Localized;
  /** The lesson's "remember" line: the concept the card is about. */
  readonly remember: Localized;
  readonly newMilestones: readonly string[];
}

/**
 * Answers the card of a lesson: graded on the server from the item's key and the time taken, then scheduled again
 * with FSRS. An answer to a card that is not due, or to an item the card no longer asks (a second tab, a double
 * click), is a conflict and changes nothing.
 */
export async function answerReviewCard(
  learner: Learner,
  input: { lessonId: string; itemId: string; choice: number; responseMs: number },
  options: PracticeOptions = {},
): Promise<ReviewAnswer> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  if (!Number.isFinite(input.responseMs) || input.responseMs < 0) {
    throw new PracticeError("bad_request", "responseMs must be a time");
  }
  const curriculum = await loadCurriculum({ ...options, db });
  const lessons = await lessonProgressRepository.list(db, learner.userId);
  const rows = await loadReviewCards(curriculum, db, learner.userId, lessons);
  const row = rows.find((card) => card.lessonId === input.lessonId);
  const lesson = curriculum.getLesson(input.lessonId);
  if (!row || !lesson) throw new PracticeError("not_found", `no review card for ${input.lessonId}`);
  if (row.dueAt.getTime() > now.getTime()) throw new PracticeError("conflict", "the card is not due");
  const card = cardRecord(row);
  // The time comes from the browser: a tab left open for days is just slow, never a number the log cannot hold.
  const responseMs = Math.min(Math.round(input.responseMs), MAX_RESPONSE_MS);
  let applied: Awaited<ReturnType<typeof applyAnswer>>;
  try {
    applied = await applyAnswer(curriculum, card, { ...input, responseMs }, now);
  } catch (error) {
    if (error instanceof ReviewAnswerError) {
      throw new PracticeError(error.code === "stale_item" ? "conflict" : "bad_request", error.message);
    }
    throw error;
  }
  const { memory, log } = applied;
  const saved = await reviewRepository.saveReview(
    db,
    learner.userId,
    input.lessonId,
    row.reps,
    {
      fsrsState: memory.state,
      stability: memory.stability,
      difficulty: memory.difficulty,
      dueAt: memory.dueAt,
      lastReviewAt: memory.lastReviewAt,
      reps: memory.reps,
      lapses: memory.lapses,
      scheduledDays: memory.scheduledDays,
      learningStep: memory.learningStep,
    },
    {
      itemId: input.itemId,
      reviewedAt: now,
      grade: log.grade,
      correct: applied.correct,
      responseMs,
      stateBefore: log.stateBefore,
      elapsedDays: log.elapsedDays,
      stabilityBefore: log.stabilityBefore,
      stabilityAfter: log.stabilityAfter,
      difficultyAfter: log.difficultyAfter,
      scheduledDays: log.scheduledDays,
    },
  );
  if (!saved) throw new PracticeError("conflict", "the card was answered already");
  const item = reviewItems(curriculum, input.lessonId).find((entry) => entry.id === input.itemId);
  return {
    correct: applied.correct,
    answer: applied.answer,
    rationale: item?.rationale ?? lesson.remember,
    remember: lesson.remember,
    newMilestones: await earnMilestones(learner, { ...options, db, now }),
  };
}
