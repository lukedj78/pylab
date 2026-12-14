import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { oneOf, REVIEW_GRADES } from "./enums.ts";

/**
 * The learner's review cards (PRD US-11, ripasso FSRS): one per finished lesson, with its FSRS memory. Scheduling is
 * computed in @pylab/review; this table only stores it. Holds no text of the learner's. RLS on user_id (0006).
 */
export const reviewCards = pgTable(
  "review_cards",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The finished lesson the card was born from (@pylab/curriculum id). */
    lessonId: text("lesson_id").notNull(),
    // FSRS memory (ts-fsrs): state 0 new · 1 learning · 2 review · 3 relearning.
    fsrsState: smallint("fsrs_state").notNull().default(0),
    stability: doublePrecision("stability").notNull().default(0),
    difficulty: doublePrecision("difficulty").notNull().default(0),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    lastReviewAt: timestamp("last_review_at", { withTimezone: true }),
    reps: integer("reps").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    scheduledDays: integer("scheduled_days").notNull().default(0),
    learningStep: integer("learning_step").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.lessonId] }),
    index("review_cards_user_due_idx").on(t.userId, t.dueAt),
    check("review_cards_fsrs_state_check", sql`${t.fsrsState} between 0 and 3`),
    check("review_cards_counts_check", sql`${t.reps} >= 0 and ${t.lapses} >= 0`),
  ],
);

/**
 * One row per answered card: the history FSRS needs to re-optimise its weights one day, and what "five cards
 * remembered in a row" is read from. Keeps the grade and the timing, not the answer. Append-only. RLS on user_id (0006).
 */
export const reviewLogs = pgTable(
  "review_logs",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lessonId: text("lesson_id").notNull(),
    /** The closed item the review asked. */
    itemId: text("item_id").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
    grade: text("grade", { enum: REVIEW_GRADES }).notNull(),
    correct: boolean("correct").notNull(),
    responseMs: integer("response_ms").notNull(),
    stateBefore: smallint("state_before").notNull(),
    elapsedDays: integer("elapsed_days").notNull(),
    stabilityBefore: doublePrecision("stability_before").notNull(),
    stabilityAfter: doublePrecision("stability_after").notNull(),
    difficultyAfter: doublePrecision("difficulty_after").notNull(),
    scheduledDays: integer("scheduled_days").notNull(),
  },
  (t) => [
    index("review_logs_user_reviewed_idx").on(t.userId, t.reviewedAt),
    // A composite key keeps a log from pointing at another user's card.
    foreignKey({
      name: "review_logs_card_fk",
      columns: [t.userId, t.lessonId],
      foreignColumns: [reviewCards.userId, reviewCards.lessonId],
    }).onDelete("cascade"),
    check("review_logs_grade_check", oneOf(t.grade, REVIEW_GRADES)),
    check("review_logs_response_ms_check", sql`${t.responseMs} >= 0`),
  ],
);
