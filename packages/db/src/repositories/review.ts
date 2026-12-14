import { and, asc, desc, eq, gte } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { reviewCards, reviewLogs } from "../schema/review.ts";

export type ReviewCardRow = typeof reviewCards.$inferSelect;
export type ReviewLogRow = typeof reviewLogs.$inferSelect;
/** A new card: the lesson and its first due date (the rest starts at the FSRS defaults). */
export type NewReviewCardRow = Pick<typeof reviewCards.$inferInsert, "lessonId" | "dueAt">;
export type NewReviewLogRow = Omit<typeof reviewLogs.$inferInsert, "id" | "userId" | "lessonId">;
/** The FSRS memory a review writes. */
export type ReviewMemoryPatch = Pick<
  ReviewCardRow,
  | "fsrsState"
  | "stability"
  | "difficulty"
  | "dueAt"
  | "lastReviewAt"
  | "reps"
  | "lapses"
  | "scheduledDays"
  | "learningStep"
>;

const owned = (userId: string, lessonId: string) =>
  and(eq(reviewCards.userId, userId), eq(reviewCards.lessonId, lessonId));

/**
 * The learner's review cards and their log. Scheduling is decided in @pylab/review (through services); this repository
 * only stores it, inside the owner's row-level-security context.
 */
export const reviewRepository = {
  /** Every card of the learner, the soonest due first. */
  list: (db: Db, userId: string) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(reviewCards)
        .where(eq(reviewCards.userId, userId))
        .orderBy(asc(reviewCards.dueAt), asc(reviewCards.lessonId)),
    ),

  /** Adds cards; a lesson that already has one is skipped (its schedule stays). Returns the cards actually added. */
  add: (db: Db, userId: string, cards: readonly NewReviewCardRow[]) =>
    cards.length
      ? withUser(db, userId, (tx) =>
          tx
            .insert(reviewCards)
            .values(cards.map((card) => ({ ...card, userId })))
            .onConflictDoNothing({ target: [reviewCards.userId, reviewCards.lessonId] })
            .returning(),
        )
      : Promise.resolve([] as ReviewCardRow[]),

  /**
   * Saves one review: the card's new memory and the log row, in one transaction. `reps` is the count the answer was
   * graded against: if another answer was saved in between (a double click, a second tab), nothing is written and null
   * comes back, so one card is never scheduled twice for one review.
   */
  saveReview: (
    db: Db,
    userId: string,
    lessonId: string,
    reps: number,
    memory: ReviewMemoryPatch,
    log: NewReviewLogRow,
  ) =>
    withUser(db, userId, async (tx) => {
      const [card] = await tx
        .update(reviewCards)
        .set(memory)
        .where(and(owned(userId, lessonId), eq(reviewCards.reps, reps)))
        .returning();
      if (!card) return null;
      const [entry] = await tx
        .insert(reviewLogs)
        .values({ ...log, userId, lessonId })
        .returning();
      return { card, log: entry as ReviewLogRow };
    }),

  /** When the learner answered cards since `since`, oldest first (the day's count, in their time zone). */
  reviewedSince: (db: Db, userId: string, since: Date) =>
    withUser(db, userId, async (tx) => {
      const rows = await tx
        .select({ at: reviewLogs.reviewedAt })
        .from(reviewLogs)
        .where(and(eq(reviewLogs.userId, userId), gte(reviewLogs.reviewedAt, since)))
        .orderBy(asc(reviewLogs.reviewedAt));
      return rows.map((row) => row.at);
    }),

  /** The latest answers, newest first: whether each was remembered (for "five cards remembered in a row"). */
  recentResults: (db: Db, userId: string, limit: number) =>
    withUser(db, userId, async (tx) => {
      const rows = await tx
        .select({ correct: reviewLogs.correct })
        .from(reviewLogs)
        .where(eq(reviewLogs.userId, userId))
        .orderBy(desc(reviewLogs.reviewedAt), desc(reviewLogs.id))
        .limit(limit);
      return rows.map((row) => row.correct);
    }),
};
