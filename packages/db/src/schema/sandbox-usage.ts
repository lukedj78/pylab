import { sql } from "drizzle-orm";
import { check, integer, pgTable, text } from "drizzle-orm/pg-core";

/**
 * How many server sandboxes the app created in each UTC calendar month (practice confirmations, the placement test,
 * exams and the author console): one counter per month, never per person, because the limit it watches is the hosting
 * plan's (Vercel Hobby, 5,000 creations a month), not a person's. It holds counts only, no user id and no content, so it
 * has no row-level security; the application role may add and update it, never delete (0021).
 */
export const sandboxUsage = pgTable(
  "sandbox_usage",
  {
    /** `2026-12`: the UTC calendar month, as the AI spend ledger counts months. */
    month: text("month").primaryKey(),
    count: integer("count").notNull().default(0),
  },
  (t) => [
    check("sandbox_usage_count_check", sql`${t.count} >= 0`),
    check("sandbox_usage_month_check", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  ],
);
