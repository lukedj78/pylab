import { index, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth.ts";

/**
 * The milestones a learner earned (PRD Decisions 6): one row per milestone key, written the first time the rules in
 * @pylab/progress-policy say it is earned and never changed afterwards, so a milestone stays earned even if the rules
 * are tuned later. `seen_at` is set when the learner has looked at it (it drives the "new" mark on Today). RLS on
 * user_id (0003).
 */
export const learnerMilestones = pgTable(
  "learner_milestones",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** A milestone id from @pylab/progress-policy, or `level-P2` for the level milestone of a band. */
    key: text("key").notNull(),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
    seenAt: timestamp("seen_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.key] }),
    index("learner_milestones_user_earned_idx").on(t.userId, t.earnedAt),
  ],
);
