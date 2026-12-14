import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { type PLACEMENT_SKILLS, placementAttempts, placementResponses } from "../schema/placement.ts";

export type PlacementAttemptRow = typeof placementAttempts.$inferSelect;
export type PlacementResponseRow = typeof placementResponses.$inferSelect;
export type PlacementSkill = (typeof PLACEMENT_SKILLS)[number];

export type NewPlacementResponse = {
  attemptId: string;
  position: number;
  skill: PlacementSkill;
  itemId: string;
  choice: number | null;
  correct: boolean;
};

/** Another answer already took this position or this item: the page sent a stale answer twice. */
export class PlacementConflictError extends Error {
  constructor() {
    super("placement answer already recorded");
    this.name = "PlacementConflictError";
  }
}

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  ((error as { code?: string }).code === "23505" || (error as { cause?: { code?: string } }).cause?.code === "23505");

export const placementRepository = {
  /** The learner's open attempt (not finished), or null. */
  open: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(placementAttempts)
        .where(and(eq(placementAttempts.userId, userId), isNull(placementAttempts.finishedAt)))
        .limit(1);
      return row ?? null;
    }),

  /** The learner's latest attempt, finished or not. */
  latest: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(placementAttempts)
        .where(eq(placementAttempts.userId, userId))
        .orderBy(desc(placementAttempts.startedAt))
        .limit(1);
      return row ?? null;
    }),

  /** The learner's last finished attempt, or null. */
  lastFinished: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(placementAttempts)
        .where(and(eq(placementAttempts.userId, userId), isNotNull(placementAttempts.finishedAt)))
        .orderBy(desc(placementAttempts.finishedAt))
        .limit(1);
      return row ?? null;
    }),

  get: (db: Db, userId: string, attemptId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(placementAttempts)
        .where(and(eq(placementAttempts.userId, userId), eq(placementAttempts.id, attemptId)))
        .limit(1);
      return row ?? null;
    }),

  /** Starts an attempt with the items suspended now; with one already open, returns that one instead. */
  start: (db: Db, userId: string, suspended: readonly string[] = []) =>
    withUser(db, userId, async (tx) => {
      const [created] = await tx
        .insert(placementAttempts)
        .values({ userId, suspended: [...suspended] })
        .onConflictDoNothing()
        .returning();
      if (created) return created;
      const [open] = await tx
        .select()
        .from(placementAttempts)
        .where(and(eq(placementAttempts.userId, userId), isNull(placementAttempts.finishedAt)))
        .limit(1);
      if (!open) throw new Error("placement start returned no row");
      return open;
    }),

  /** The attempt's answers, in order. */
  responses: (db: Db, userId: string, attemptId: string) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(placementResponses)
        .where(and(eq(placementResponses.userId, userId), eq(placementResponses.attemptId, attemptId)))
        .orderBy(asc(placementResponses.position)),
    ),

  /**
   * Stores one answer to the learner's own open attempt; a second answer at the same position or to the same item
   * throws PlacementConflictError. (The foreign key alone would accept another person's attempt id.)
   */
  record: (db: Db, userId: string, response: NewPlacementResponse) =>
    withUser(db, userId, async (tx) => {
      const [attempt] = await tx
        .select({ id: placementAttempts.id })
        .from(placementAttempts)
        .where(
          and(
            eq(placementAttempts.userId, userId),
            eq(placementAttempts.id, response.attemptId),
            isNull(placementAttempts.finishedAt),
          ),
        )
        .limit(1);
      if (!attempt) throw new Error("no open placement attempt with this id for this learner");
      try {
        const [row] = await tx
          .insert(placementResponses)
          .values({ ...response, userId })
          .returning();
        await tx
          .update(placementAttempts)
          .set({ updatedAt: new Date() })
          .where(and(eq(placementAttempts.userId, userId), eq(placementAttempts.id, response.attemptId)));
        return row;
      } catch (error) {
        if (isUniqueViolation(error)) throw new PlacementConflictError();
        throw error;
      }
    }),

  /** Marks the attempt finished (idempotent). */
  finish: (db: Db, userId: string, attemptId: string, at: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .update(placementAttempts)
        .set({ finishedAt: at })
        .where(
          and(
            eq(placementAttempts.userId, userId),
            eq(placementAttempts.id, attemptId),
            isNull(placementAttempts.finishedAt),
          ),
        )
        .returning();
      return row ?? null;
    }),
};
