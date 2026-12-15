import type { Band } from "@pylab/contracts";
import { and, asc, desc, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import {
  type ExamSkill,
  examAttempts,
  examResponses,
  examRubricRuns,
  type RubricOutcome,
  type StoredRubricEntry,
} from "../schema/exam.ts";

export type ExamAttemptRow = typeof examAttempts.$inferSelect;
export type ExamResponseRow = typeof examResponses.$inferSelect;
export type ExamRubricRunRow = typeof examRubricRuns.$inferSelect;

/** One try of a rubric run: criteria for a run that holds, problems for a refused draft. */
export type NewExamRubricRun = {
  attemptId: string;
  run: number;
  try: number;
  rulesVersion: string;
  outcome: RubricOutcome;
  criteria: StoredRubricEntry[] | null;
  problems: string[] | null;
};

export type NewExamAttempt = {
  band: Band;
  version: number;
  rulesVersion: string;
  carried: readonly ExamSkill[];
  /** The published version of the form's entry (content_entries) the attempt took. */
  formContentVersion?: number | null;
};

export type NewExamResponse = {
  attemptId: string;
  skill: ExamSkill;
  itemId: string;
  choice: number | null;
  correct: boolean;
  /** The published version of the item answered (content_entries). */
  itemVersion?: number | null;
};

export type ExamGrade = {
  promoted: boolean;
  passedNow: readonly ExamSkill[];
  verdict: Record<string, unknown>;
};

/** Another answer to this item is already stored: an old tab, a double click. */
export class ExamConflictError extends Error {
  constructor() {
    super("exam answer already recorded");
    this.name = "ExamConflictError";
  }
}

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  ((error as { code?: string }).code === "23505" || (error as { cause?: { code?: string } }).cause?.code === "23505");

export const examRepository = {
  /** The learner's open attempt (not finished), or null. */
  open: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), isNull(examAttempts.finishedAt)))
        .limit(1);
      return row ?? null;
    }),

  get: (db: Db, userId: string, attemptId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), eq(examAttempts.id, attemptId)))
        .limit(1);
      return row ?? null;
    }),

  /** The learner's finished attempts at a band's exam, oldest first. */
  finished: (db: Db, userId: string, band: Band) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), eq(examAttempts.band, band), isNotNull(examAttempts.finishedAt)))
        .orderBy(asc(examAttempts.finishedAt)),
    ),

  /** The learner's last finished attempt at any band, or null. */
  lastFinished: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), isNotNull(examAttempts.finishedAt)))
        .orderBy(desc(examAttempts.finishedAt))
        .limit(1);
      return row ?? null;
    }),

  /** Starts an attempt; with one already open, returns that one instead (`created` false). */
  start: (db: Db, userId: string, attempt: NewExamAttempt) =>
    withUser(db, userId, async (tx) => {
      const [created] = await tx
        .insert(examAttempts)
        .values({ ...attempt, carried: [...attempt.carried], userId })
        .onConflictDoNothing()
        .returning();
      if (created) return { attempt: created, created: true };
      const [open] = await tx
        .select()
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), isNull(examAttempts.finishedAt)))
        .limit(1);
      if (!open) throw new Error("exam start returned no row");
      return { attempt: open, created: false };
    }),

  /** The attempt's answers, in the order they were given. */
  responses: (db: Db, userId: string, attemptId: string) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(examResponses)
        .where(and(eq(examResponses.userId, userId), eq(examResponses.attemptId, attemptId)))
        .orderBy(asc(examResponses.createdAt), asc(examResponses.id)),
    ),

  /**
   * Stores one answer to the learner's own open attempt; a second answer to the same item throws ExamConflictError.
   * (The foreign key alone would accept another person's attempt id.)
   */
  record: (db: Db, userId: string, response: NewExamResponse) =>
    withUser(db, userId, async (tx) => {
      const [attempt] = await tx
        .select({ id: examAttempts.id })
        .from(examAttempts)
        .where(
          and(
            eq(examAttempts.userId, userId),
            eq(examAttempts.id, response.attemptId),
            isNull(examAttempts.finishedAt),
          ),
        )
        .limit(1);
      if (!attempt) throw new Error("no open exam attempt with this id for this learner");
      try {
        const [row] = await tx
          .insert(examResponses)
          .values({ ...response, userId })
          .returning();
        await tx
          .update(examAttempts)
          .set({ updatedAt: new Date() })
          .where(and(eq(examAttempts.userId, userId), eq(examAttempts.id, response.attemptId)));
        return row;
      } catch (error) {
        if (isUniqueViolation(error)) throw new ExamConflictError();
        throw error;
      }
    }),

  /** Marks the attempt finished with its grade; only the first call does it (null after). */
  finish: (db: Db, userId: string, attemptId: string, grade: ExamGrade, at: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .update(examAttempts)
        .set({
          finishedAt: at,
          promoted: grade.promoted,
          passedNow: [...grade.passedNow],
          verdict: grade.verdict,
          assessingUntil: null,
        })
        .where(and(eq(examAttempts.userId, userId), eq(examAttempts.id, attemptId), isNull(examAttempts.finishedAt)))
        .returning();
      return row ?? null;
    }),

  /** The tries of the attempt's rubric runs, by run then try. */
  rubricRuns: (db: Db, userId: string, attemptId: string) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(examRubricRuns)
        .where(and(eq(examRubricRuns.userId, userId), eq(examRubricRuns.attemptId, attemptId)))
        .orderBy(asc(examRubricRuns.run), asc(examRubricRuns.try)),
    ),

  /**
   * Stores one try of a rubric run on the learner's own open attempt. The same run and try stored meanwhile (two
   * gradings at once) keeps the first: null is returned and nothing changes.
   */
  recordRubricRun: (db: Db, userId: string, input: NewExamRubricRun) =>
    withUser(db, userId, async (tx) => {
      const [attempt] = await tx
        .select({ id: examAttempts.id })
        .from(examAttempts)
        .where(
          and(eq(examAttempts.userId, userId), eq(examAttempts.id, input.attemptId), isNull(examAttempts.finishedAt)),
        )
        .limit(1);
      if (!attempt) throw new Error("no open exam attempt with this id for this learner");
      const [row] = await tx
        .insert(examRubricRuns)
        .values({ ...input, userId })
        .onConflictDoNothing()
        .returning();
      return row ?? null;
    }),

  /**
   * Takes the lease of the learner's open attempt for a grading that asks the assessor (#166): only when no other
   * grading holds it (null, or past `now`). Returns the lease's end, the token to renew and release it, or null.
   */
  claimAssessment: (db: Db, userId: string, attemptId: string, until: Date, now: Date) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .update(examAttempts)
        .set({ assessingUntil: until })
        .where(
          and(
            eq(examAttempts.userId, userId),
            eq(examAttempts.id, attemptId),
            isNull(examAttempts.finishedAt),
            or(isNull(examAttempts.assessingUntil), lt(examAttempts.assessingUntil, now)),
          ),
        )
        .returning({ until: examAttempts.assessingUntil });
      return row?.until ?? null;
    }),

  /** Moves the lease's end, if this grading still holds it (`held`, as claimed or last renewed). */
  renewAssessment: (db: Db, userId: string, attemptId: string, held: Date, until: Date) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .update(examAttempts)
        .set({ assessingUntil: until })
        .where(
          and(
            eq(examAttempts.userId, userId),
            eq(examAttempts.id, attemptId),
            isNull(examAttempts.finishedAt),
            eq(examAttempts.assessingUntil, held),
          ),
        )
        .returning({ until: examAttempts.assessingUntil });
      return row?.until ?? null;
    }),

  /** Gives the lease back, if this grading still holds it. */
  releaseAssessment: (db: Db, userId: string, attemptId: string, held: Date) =>
    withUser(db, userId, async (tx) => {
      await tx
        .update(examAttempts)
        .set({ assessingUntil: null })
        .where(
          and(eq(examAttempts.userId, userId), eq(examAttempts.id, attemptId), eq(examAttempts.assessingUntil, held)),
        );
    }),

  /**
   * An admin's way out for a rubric run refused twice (#166): removes that run's refused tries of the learner's open
   * attempt, so the run is asked again with two fresh tries. Runs that held are never touched. Returns what was
   * removed, for the admin record.
   */
  resetRubricRun: (db: Db, userId: string, attemptId: string, run: number) =>
    withUser(db, userId, async (tx) => {
      const [attempt] = await tx
        .select({ id: examAttempts.id })
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), eq(examAttempts.id, attemptId), isNull(examAttempts.finishedAt)))
        .limit(1);
      if (!attempt) return [];
      return tx
        .delete(examRubricRuns)
        .where(
          and(
            eq(examRubricRuns.userId, userId),
            eq(examRubricRuns.attemptId, attemptId),
            eq(examRubricRuns.run, run),
            eq(examRubricRuns.outcome, "invalid"),
          ),
        )
        .returning();
    }),
};
