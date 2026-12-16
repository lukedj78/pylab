import type { Band } from "@pylab/contracts";
import { and, asc, desc, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import {
  type AiProjectCallStatus,
  aiProjectCalls,
  type ExamSkill,
  type ExamTrack,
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
  /** The AI track's exam (#20); the Python ladder's when absent. */
  track?: ExamTrack;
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
  /** The learner's open attempt (not finished) on a track, or null. */
  open: (db: Db, userId: string, track: ExamTrack = "python") =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), eq(examAttempts.track, track), isNull(examAttempts.finishedAt)))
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

  /** The learner's finished attempts at a band's exam (or the AI track's, whose band is P3), oldest first. */
  finished: (db: Db, userId: string, band: Band, track: ExamTrack = "python") =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(examAttempts)
        .where(
          and(
            eq(examAttempts.userId, userId),
            eq(examAttempts.band, band),
            eq(examAttempts.track, track),
            isNotNull(examAttempts.finishedAt),
          ),
        )
        .orderBy(asc(examAttempts.finishedAt)),
    ),

  /** The learner's last finished attempt at any band of a track, or null. */
  lastFinished: (db: Db, userId: string, track: ExamTrack = "python") =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), eq(examAttempts.track, track), isNotNull(examAttempts.finishedAt)))
        .orderBy(desc(examAttempts.finishedAt))
        .limit(1);
      return row ?? null;
    }),

  /** Starts an attempt; with one already open on its track, returns that one instead (`created` false). */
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
        .where(
          and(
            eq(examAttempts.userId, userId),
            eq(examAttempts.track, attempt.track ?? "python"),
            isNull(examAttempts.finishedAt),
          ),
        )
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

export type AiProjectCallRow = typeof aiProjectCalls.$inferSelect;

/** A call held against the attempt's cap, or refused because it would pass it. */
export type AiProjectReservation =
  | { readonly kind: "reserved"; readonly callId: string; readonly spentUsd: number }
  | { readonly kind: "refused"; readonly spentUsd: number };

/** What the calls of one run did: how many, how many the cap refused or the provider failed, and what they cost. */
export type AiProjectRunSummary = {
  readonly calls: number;
  readonly refused: number;
  readonly failed: number;
  readonly costUsd: number;
};

/** What counts against the cap: settled calls at their cost, calls under way at what they could cost. */
const heldUsd = sql<number>`coalesce(sum(case
  when ${aiProjectCalls.status} = 'settled' then ${aiProjectCalls.costUsd}
  when ${aiProjectCalls.status} = 'reserved' then ${aiProjectCalls.reservedUsd}
  else 0 end), 0)::float8`;

const settle = (status: AiProjectCallStatus, extra: Partial<AiProjectCallRow> = {}) => ({
  status,
  settledAt: new Date(),
  ...extra,
});

/**
 * The real model's calls in the AI exam's final project (#20). `reserve` holds a call's highest cost under a lock on
 * the attempt row, so calls running at once (parallel tests, a second tab) are counted one after the other and the
 * attempt's spend never passes `capUsd`. Always within the learner's own rows (RLS).
 */
export const aiProjectCallRepository = {
  reserve: (
    db: Db,
    userId: string,
    input: { attemptId: string; runId: string; reservedUsd: number; capUsd: number },
  ): Promise<AiProjectReservation> =>
    withUser(db, userId, async (tx) => {
      const [attempt] = await tx
        .select({ id: examAttempts.id })
        .from(examAttempts)
        .where(and(eq(examAttempts.userId, userId), eq(examAttempts.id, input.attemptId)))
        .for("update");
      if (!attempt) throw new Error("ai project call: no such attempt");
      const [held] = await tx
        .select({ usd: heldUsd })
        .from(aiProjectCalls)
        .where(and(eq(aiProjectCalls.userId, userId), eq(aiProjectCalls.attemptId, input.attemptId)));
      const spentUsd = Number(held?.usd ?? 0);
      const over = spentUsd + input.reservedUsd > input.capUsd + 1e-12;
      // One refused row per run is enough to tell the page: a program looping past the cap writes no more.
      if (over) {
        const [already] = await tx
          .select({ id: aiProjectCalls.id })
          .from(aiProjectCalls)
          .where(
            and(
              eq(aiProjectCalls.userId, userId),
              eq(aiProjectCalls.runId, input.runId),
              eq(aiProjectCalls.status, "refused"),
            ),
          )
          .limit(1);
        if (already) return { kind: "refused", spentUsd };
      }
      const [row] = await tx
        .insert(aiProjectCalls)
        .values({
          userId,
          attemptId: input.attemptId,
          runId: input.runId,
          status: over ? "refused" : "reserved",
          reservedUsd: over ? 0 : input.reservedUsd,
          ...(over ? { settledAt: new Date() } : {}),
        })
        .returning({ id: aiProjectCalls.id });
      if (!row) throw new Error("ai project call: insert returned no row");
      return over ? { kind: "refused", spentUsd } : { kind: "reserved", callId: row.id, spentUsd };
    }),

  /** The answer came: the call costs what it cost (never more than it held, which the caller makes sure of). */
  settle: (
    db: Db,
    userId: string,
    callId: string,
    usage: { costUsd: number; inputTokens: number; outputTokens: number },
  ) =>
    withUser(db, userId, async (tx) => {
      await tx
        .update(aiProjectCalls)
        .set(settle("settled", usage))
        .where(
          and(eq(aiProjectCalls.userId, userId), eq(aiProjectCalls.id, callId), eq(aiProjectCalls.status, "reserved")),
        );
    }),

  /**
   * The provider did not answer (`failed`), or refused the request itself (`rejected`): the hold is freed, the call
   * costs nothing against the cap.
   */
  fail: (db: Db, userId: string, callId: string, status: "failed" | "rejected" = "failed") =>
    withUser(db, userId, async (tx) => {
      await tx
        .update(aiProjectCalls)
        .set(settle(status))
        .where(
          and(eq(aiProjectCalls.userId, userId), eq(aiProjectCalls.id, callId), eq(aiProjectCalls.status, "reserved")),
        );
    }),

  /** The attempt's spend so far, held calls included (USD). */
  spent: (db: Db, userId: string, attemptId: string) =>
    withUser(db, userId, async (tx) => {
      const [held] = await tx
        .select({ usd: heldUsd })
        .from(aiProjectCalls)
        .where(and(eq(aiProjectCalls.userId, userId), eq(aiProjectCalls.attemptId, attemptId)));
      return Number(held?.usd ?? 0);
    }),

  /** The calls of one run, for the page and the hand-in. */
  run: (db: Db, userId: string, runId: string): Promise<AiProjectRunSummary> =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select({
          calls: sql<number>`count(*)::int`,
          refused: sql<number>`count(*) filter (where ${aiProjectCalls.status} = 'refused')::int`,
          failed: sql<number>`count(*) filter (where ${aiProjectCalls.status} = 'failed')::int`,
          costUsd: sql<number>`coalesce(sum(${aiProjectCalls.costUsd}) filter (where ${aiProjectCalls.status} = 'settled'), 0)::float8`,
        })
        .from(aiProjectCalls)
        .where(and(eq(aiProjectCalls.userId, userId), eq(aiProjectCalls.runId, runId)));
      return {
        calls: Number(row?.calls ?? 0),
        refused: Number(row?.refused ?? 0),
        failed: Number(row?.failed ?? 0),
        costUsd: Number(row?.costUsd ?? 0),
      };
    }),

  /** Every call of an attempt, oldest first (the submitted event's count and cost). */
  ofAttempt: (db: Db, userId: string, attemptId: string) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(aiProjectCalls)
        .where(and(eq(aiProjectCalls.userId, userId), eq(aiProjectCalls.attemptId, attemptId)))
        .orderBy(asc(aiProjectCalls.createdAt)),
    ),
};
