import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import type { SubmissionContext } from "../schema/enums.ts";
import { itemAnswers, lessonProgress } from "../schema/practice.ts";
import { codeSubmissions } from "../schema/submissions.ts";

export type LessonProgressRow = typeof lessonProgress.$inferSelect;
export type ItemAnswerRow = typeof itemAnswers.$inferSelect;

/**
 * One graded attempt on an item, code or closed, as the learner model and the summaries read it. `verified` is false
 * for a code check graded by the learner's browser (runner "browser"): the server never saw it run, so it counts for
 * practice but never towards the exam (PRD Decisions 6). Closed answers and server runs are graded on the server.
 */
export type ItemOutcome = {
  itemId: string;
  passed: boolean;
  at: Date;
  verified: boolean;
  /** Where the attempt was made: only `practice` counts as a practice day (placement and exam runs do not). */
  context: SubmissionContext;
};

export const lessonProgressRepository = {
  /** Every lesson the learner opened, oldest first. */
  list: (db: Db, userId: string) =>
    withUser(db, userId, (tx) =>
      tx.select().from(lessonProgress).where(eq(lessonProgress.userId, userId)).orderBy(lessonProgress.startedAt),
    ),

  get: (db: Db, userId: string, lessonId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(lessonProgress)
        .where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.lessonId, lessonId)))
        .limit(1);
      return row ?? null;
    }),

  /**
   * Opens the lesson (once) and moves its step forward to `step`; a lower step never moves it back. `complete`
   * stamps the first completion and keeps it.
   */
  advance: (db: Db, userId: string, lessonId: string, step: number, complete = false, now: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      if (!Number.isInteger(step) || step < 0) throw new Error("step must be a non-negative integer");
      const completedAt = complete ? now : null;
      const [row] = await tx
        .insert(lessonProgress)
        .values({ userId, lessonId, step, startedAt: now, updatedAt: now, completedAt })
        .onConflictDoUpdate({
          target: [lessonProgress.userId, lessonProgress.lessonId],
          set: {
            step: sql`greatest(${lessonProgress.step}, excluded.step)`,
            updatedAt: now,
            completedAt: sql`coalesce(${lessonProgress.completedAt}, excluded.completed_at)`,
          },
        })
        .returning();
      if (!row) throw new Error("lesson progress upsert returned no row");
      return row;
    }),

  /** Marks an item's solution as shown in this lesson (it will not count as solved). */
  markSolutionShown: (db: Db, userId: string, lessonId: string, itemId: string, now: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .insert(lessonProgress)
        .values({ userId, lessonId, solutionShown: [itemId], startedAt: now, updatedAt: now })
        .onConflictDoUpdate({
          target: [lessonProgress.userId, lessonProgress.lessonId],
          set: {
            solutionShown: sql`case when ${lessonProgress.solutionShown} ? ${itemId} then ${lessonProgress.solutionShown}
              else ${lessonProgress.solutionShown} || ${JSON.stringify([itemId])}::jsonb end`,
            updatedAt: now,
          },
        })
        .returning();
      if (!row) throw new Error("lesson progress upsert returned no row");
      return row;
    }),
};

/** Hints per item are capped at three: the tutor's ladder (PRD US-10). */
export const MAX_HINTS = 3;

export const hintRepository = {
  /**
   * Counts one more hint on an item of a lesson and returns the new count, capped at MAX_HINTS: a fourth request
   * returns 3 and changes nothing.
   */
  next: (db: Db, userId: string, lessonId: string, itemId: string, now: Date = new Date()) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .insert(lessonProgress)
        .values({ userId, lessonId, hints: { [itemId]: 1 }, startedAt: now, updatedAt: now })
        .onConflictDoUpdate({
          target: [lessonProgress.userId, lessonProgress.lessonId],
          set: {
            hints: sql`jsonb_set(${lessonProgress.hints}, ${`{${itemId}}`}::text[],
              to_jsonb(least(coalesce((${lessonProgress.hints} ->> ${itemId})::int, 0) + 1, ${MAX_HINTS})))`,
            updatedAt: now,
          },
        })
        .returning({ hints: lessonProgress.hints });
      return row?.hints[itemId] ?? 0;
    }),
};

export const itemAnswerRepository = {
  record: (
    db: Db,
    userId: string,
    input: { itemId: string; context: SubmissionContext; choice: number; correct: boolean },
  ) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .insert(itemAnswers)
        .values({ userId, ...input })
        .returning();
      if (!row) throw new Error("item answer insert returned no row");
      return row;
    }),
};

export const practiceHistoryRepository = {
  /**
   * Every graded attempt since `since`, code runs and closed answers together, oldest first: what the learner model,
   * the week and the last-result card read. Code runs without tests (a plain "Run") are not stored, so every row here
   * is graded.
   */
  // Every context (practice, placement, exam) together: placement and exam runs are always server-graded.
  outcomesSince: (db: Db, userId: string, since: Date) =>
    withUser(db, userId, async (tx): Promise<ItemOutcome[]> => {
      const code = await tx
        .select({
          itemId: codeSubmissions.itemId,
          passed: codeSubmissions.passed,
          at: codeSubmissions.createdAt,
          runner: codeSubmissions.runner,
          context: codeSubmissions.context,
        })
        .from(codeSubmissions)
        .where(and(eq(codeSubmissions.userId, userId), gte(codeSubmissions.createdAt, since)));
      const closed = await tx
        .select({
          itemId: itemAnswers.itemId,
          passed: itemAnswers.correct,
          at: itemAnswers.createdAt,
          context: itemAnswers.context,
        })
        .from(itemAnswers)
        .where(and(eq(itemAnswers.userId, userId), gte(itemAnswers.createdAt, since)));
      return [
        ...code.map(({ runner, ...outcome }) => ({ ...outcome, verified: runner === "server" })),
        ...closed.map((outcome) => ({ ...outcome, verified: true })),
      ].sort((a, b) => a.at.getTime() - b.at.getTime());
    }),

  /**
   * Of the given items, those the learner has passed (a server run with every test green, or a right answer) and those
   * they answered at all (closed items: one answer is enough to move on, right or wrong).
   */
  itemStatus: (db: Db, userId: string, itemIds: readonly string[]) =>
    withUser(db, userId, async (tx) => {
      const ids = [...itemIds];
      const passed = new Set<string>();
      const answered = new Set<string>();
      if (ids.length === 0) return { passed, answered };
      const code = await tx
        .selectDistinct({ itemId: codeSubmissions.itemId })
        .from(codeSubmissions)
        .where(
          and(
            eq(codeSubmissions.userId, userId),
            inArray(codeSubmissions.itemId, ids),
            eq(codeSubmissions.passed, true),
            // Only the server's run solves an item: a pass stored from a browser report (before #6) does not.
            eq(codeSubmissions.runner, "server"),
          ),
        );
      for (const row of code) passed.add(row.itemId);
      const closed = await tx
        .select({ itemId: itemAnswers.itemId, correct: itemAnswers.correct })
        .from(itemAnswers)
        .where(and(eq(itemAnswers.userId, userId), inArray(itemAnswers.itemId, ids)));
      for (const row of closed) {
        answered.add(row.itemId);
        if (row.correct) passed.add(row.itemId);
      }
      return { passed, answered };
    }),

  /**
   * The admin's summary of a learner's practice (board J5): how many practice items they solved (a server run with every
   * test green, or a right answer: a browser pass stored before #6 does not count), and when they last practised.
   * Counts and a date only: never the code or the answers.
   */
  summary: (db: Db, userId: string) =>
    withUser(db, userId, async (tx): Promise<{ solved: number; lastAt: Date | null }> => {
      const [code, closed] = await Promise.all([
        tx
          .select({
            ids: sql<
              string[]
            >`coalesce(array_agg(distinct ${codeSubmissions.itemId}) filter (where ${codeSubmissions.passed} and ${codeSubmissions.runner} = 'server'), '{}')`,
            last: sql<string | null>`max(${codeSubmissions.createdAt})`,
          })
          .from(codeSubmissions)
          .where(and(eq(codeSubmissions.userId, userId), eq(codeSubmissions.context, "practice"))),
        tx
          .select({
            ids: sql<
              string[]
            >`coalesce(array_agg(distinct ${itemAnswers.itemId}) filter (where ${itemAnswers.correct}), '{}')`,
            last: sql<string | null>`max(${itemAnswers.createdAt})`,
          })
          .from(itemAnswers)
          .where(and(eq(itemAnswers.userId, userId), eq(itemAnswers.context, "practice"))),
      ]);
      const solved = new Set([...(code[0]?.ids ?? []), ...(closed[0]?.ids ?? [])]).size;
      const dates = [code[0]?.last, closed[0]?.last].flatMap((d) => (d ? [new Date(d)] : []));
      const lastAt = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;
      return { solved, lastAt };
    }),

  /** The latest finished lesson, or null. */
  lastCompleted: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(lessonProgress)
        .where(and(eq(lessonProgress.userId, userId), isNotNull(lessonProgress.completedAt)))
        .orderBy(desc(lessonProgress.completedAt))
        .limit(1);
      return row ?? null;
    }),
};
