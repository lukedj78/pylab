import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { oneOf, SUBMISSION_CONTEXTS, SUBMISSION_RUNNERS } from "./enums.ts";

/** One test's outcome, by the test's public name. Hidden tests are named, never shown with their code. */
export type SubmissionTestResult = { name: string; passed: boolean };

/**
 * Code a learner sent to be run against an item's tests, with the outcome (handoff §Database: code_submissions).
 * The learner's code is personal data: row-level security on user_id (0001) and the retention job clears `code` after
 * DATA_RETENTION_DAYS, keeping the outcome. Correctness is decided by the tests, never by a model.
 */
export const codeSubmissions = pgTable(
  "code_submissions",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The item's permanent id. */
    itemId: text("item_id").notNull(),
    /** The content version of the item run (content_entries); null for runs made before content moved there. */
    itemVersion: integer("item_version"),
    context: text("context", { enum: SUBMISSION_CONTEXTS }).notNull(),
    runner: text("runner", { enum: SUBMISSION_RUNNERS }).notNull(),
    /** The code as sent; null once the retention job has cleared it. */
    code: text("code"),
    /** True only when every test passed within the limits. */
    passed: boolean("passed").notNull(),
    testsPassed: integer("tests_passed").notNull(),
    testsTotal: integer("tests_total").notNull(),
    results: jsonb("results").$type<SubmissionTestResult[]>().notNull().default(sql`'[]'::jsonb`),
    durationMs: integer("duration_ms"),
    /** The exception class (SyntaxError, TimeoutError, MemoryError…) when the run did not complete; null otherwise. */
    errorKind: text("error_kind"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("code_submissions_user_created_idx").on(t.userId, t.createdAt),
    index("code_submissions_user_item_idx").on(t.userId, t.itemId),
    check("code_submissions_context_check", oneOf(t.context, SUBMISSION_CONTEXTS)),
    check("code_submissions_runner_check", oneOf(t.runner, SUBMISSION_RUNNERS)),
    check(
      "code_submissions_tests_check",
      sql`${t.testsTotal} >= 0 and ${t.testsPassed} >= 0 and ${t.testsPassed} <= ${t.testsTotal}`,
    ),
    check("code_submissions_passed_check", sql`not ${t.passed} or ${t.testsPassed} = ${t.testsTotal}`),
    // Only the server's run can pass (PRD Decisions 6). Added NOT VALID in 0021: rows stored from a browser report before
    // #6 stay as history (and count for the week's summaries, never as a solved item). Postgres checks a NOT VALID
    // constraint again on every update of an old row, so a row without code passes: the daily retention job clears
    // the code of those old rows (retention.ts), and every new row stores its code.
    check("code_submissions_server_pass_check", sql`not ${t.passed} or ${t.runner} = 'server' or ${t.code} is null`),
  ],
);
