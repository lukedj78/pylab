import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { oneOf } from "./enums.ts";

/** The four skills of the placement test, in the order of its sections (@pylab/assessment PLACEMENT_SECTIONS). */
export const PLACEMENT_SKILLS = ["concepts", "read_code", "debug", "write_code"] as const;

/**
 * One placement test (US-4, board B1–B4). The run is a pure function of its answers (@pylab/assessment), so the row
 * keeps only what must not change while it lasts: the items suspended when it began (the engine's item memory). An
 * attempt is open until finished; leaving the page pauses it, and the next visit resumes it. At most one open
 * attempt per learner. RLS on user_id (0003).
 */
export const placementAttempts = pgTable(
  "placement_attempts",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Item ids suspended when the attempt began: fixed for the attempt, so the same answers give the same item. */
    suspended: jsonb("suspended").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    /** Last answer or pause: an attempt left for a while is resumed where it was. */
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("placement_attempts_user_started_idx").on(t.userId, t.startedAt),
    // One open attempt per learner: a second "start" resumes the first.
    uniqueIndex("placement_attempts_one_open_idx").on(t.userId).where(sql`${t.finishedAt} is null`),
  ],
);

/**
 * One answer of a placement attempt, in order. `correct` is decided on the server: the key of a closed item, every
 * test (hidden ones included) of a code item run in the server sandbox. "I don't know" is a wrong answer with no
 * choice. Append-only. RLS on user_id (0003).
 */
export const placementResponses = pgTable(
  "placement_responses",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => placementAttempts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** 0-based position in the attempt. */
    position: integer("position").notNull(),
    skill: text("skill", { enum: PLACEMENT_SKILLS }).notNull(),
    itemId: text("item_id").notNull(),
    /** The option picked for a closed item (0..3), null for "I don't know" and code items. */
    choice: integer("choice"),
    correct: boolean("correct").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("placement_responses_attempt_item_unique").on(t.attemptId, t.itemId),
    unique("placement_responses_attempt_position_unique").on(t.attemptId, t.position),
    index("placement_responses_user_idx").on(t.userId),
    check("placement_responses_skill_check", oneOf(t.skill, PLACEMENT_SKILLS)),
    check("placement_responses_choice_check", sql`${t.choice} is null or ${t.choice} between 0 and 3`),
    check("placement_responses_position_check", sql`${t.position} >= 0`),
  ],
);
