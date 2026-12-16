import { check, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { oneOf } from "./enums.ts";

/** The tracks that branch off the Python ladder and keep a progress row of their own (PRD Decisions 8). */
export const BRANCH_TRACKS = ["ai"] as const;
export type BranchTrack = (typeof BRANCH_TRACKS)[number];

/**
 * A learner's own state on a branch track (#13), beside the Python ladder's (`user_profiles.current_path`, which the
 * track never touches). Its lessons are ordinary `lesson_progress` rows; this row only holds the track's moments: when
 * the opening screen (board N4) was first shown, so the P3 exam's result sends there once, and when the learner first
 * opened the track (a lesson of it), the `track_opened` event. Additive (migration 0017); RLS on user_id.
 */
export const trackProgress = pgTable(
  "track_progress",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    track: text("track", { enum: BRANCH_TRACKS }).notNull(),
    /** The opening screen was shown: the exam result does not send there again. */
    introSeenAt: timestamp("intro_seen_at", { withTimezone: true }),
    /** The learner opened the track for the first time (from N4, Percorso or Today). Never changes after. */
    openedAt: timestamp("opened_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.track] }),
    check("track_progress_track_check", oneOf(t.track, BRANCH_TRACKS)),
  ],
);
