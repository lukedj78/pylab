import { sql } from "drizzle-orm";
import { check, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { BANDS, LEARNING_PATHS, oneOf } from "./enums.ts";

/**
 * The learner's profile: overall band (null until the first placement test), the band earned by exam, the learning path in use and the
 * preferred session length. One row per user. Per-skill estimates belong to the learner model, not here.
 * User-owned table: RLS on user_id (migrations/0001).
 */
export const userProfiles = pgTable(
  "user_profiles",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    overallBand: text("overall_band", { enum: BANDS }),
    currentPath: text("current_path", { enum: LEARNING_PATHS }),
    /** The band earned by passing a level-up exam (null until the first): never lowered by a placement test. */
    earnedBand: text("earned_band", { enum: BANDS }),
    preferredSessionMinutes: integer("preferred_session_minutes").notNull().default(15),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("user_profiles_overall_band_check", oneOf(t.overallBand, BANDS)),
    check("user_profiles_earned_band_check", oneOf(t.earnedBand, BANDS)),
    check("user_profiles_current_path_check", oneOf(t.currentPath, LEARNING_PATHS)),
    check("user_profiles_session_minutes_check", sql`${t.preferredSessionMinutes} between 5 and 60`),
  ],
);
