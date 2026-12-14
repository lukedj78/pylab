import { sql } from "drizzle-orm";
import { check, date, integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { user } from "./auth.ts";

/**
 * What each person asked of the paid models today, per kind (a tutor chat message, a written-answer correction, a
 * placement scoring): the per-person daily caps that keep one account, or a script behind it, from spending without
 * limit. A day is a UTC calendar day. Counts only, no content. RLS on user_id (0001).
 */
export const dailyUsage = pgTable(
  "daily_usage",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    kind: text("kind").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day, t.kind] }), check("daily_usage_count_check", sql`${t.count} >= 0`)],
);
