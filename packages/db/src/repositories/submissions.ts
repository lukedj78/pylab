import { and, desc, eq } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import type { SubmissionContext, SubmissionRunner } from "../schema/enums.ts";
import { codeSubmissions, type SubmissionTestResult } from "../schema/submissions.ts";

export type CodeSubmissionRow = typeof codeSubmissions.$inferSelect;

/** One run of the learner's code against an item's tests, as the sandbox reported it. */
export type NewCodeSubmission = {
  itemId: string;
  context: SubmissionContext;
  runner: SubmissionRunner;
  code: string;
  results: SubmissionTestResult[];
  durationMs?: number | null;
  errorKind?: string | null;
  /** Constructs the item requires that the code does not use (an item's `requires`): the run cannot be a pass. */
  missing?: readonly string[];
  /** The published version of the item that was run (content_entries); null for a run that did not note it. */
  itemVersion?: number | null;
};

export const codeSubmissionRepository = {
  /**
   * Stores a run. Passed only when the sandbox on the server ran it, there was at least one test, every test passed, the
   * run ended without an error and no required construct is missing: the count and the verdict come from the results,
   * never from the caller. A run reported by the browser is never a pass, so nothing forged there can mark an item as
   * solved (PRD Decisions 6).
   */
  record: (db: Db, userId: string, input: NewCodeSubmission) =>
    withUser(db, userId, async (tx) => {
      const testsTotal = input.results.length;
      const testsPassed = input.results.filter((r) => r.passed).length;
      const passed =
        input.runner === "server" &&
        testsTotal > 0 &&
        testsPassed === testsTotal &&
        !input.errorKind &&
        (input.missing?.length ?? 0) === 0;
      const [row] = await tx
        .insert(codeSubmissions)
        .values({
          userId,
          itemId: input.itemId,
          context: input.context,
          runner: input.runner,
          code: input.code,
          results: input.results,
          testsPassed,
          testsTotal,
          passed,
          durationMs: input.durationMs ?? null,
          errorKind: input.errorKind ?? null,
          itemVersion: input.itemVersion ?? null,
        })
        .returning();
      if (!row) throw new Error("code submission insert returned no row");
      return row;
    }),

  /** The learner's runs of one item, newest first. */
  listForItem: (db: Db, userId: string, itemId: string, limit = 20) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(codeSubmissions)
        .where(and(eq(codeSubmissions.userId, userId), eq(codeSubmissions.itemId, itemId)))
        .orderBy(desc(codeSubmissions.createdAt))
        .limit(limit),
    ),

  /** The learner's latest runs, newest first. */
  listRecent: (db: Db, userId: string, limit = 50) =>
    withUser(db, userId, (tx) =>
      tx
        .select()
        .from(codeSubmissions)
        .where(eq(codeSubmissions.userId, userId))
        .orderBy(desc(codeSubmissions.createdAt))
        .limit(limit),
    ),
};
