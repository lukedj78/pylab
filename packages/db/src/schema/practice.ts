import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { oneOf, SUBMISSION_CONTEXTS } from "./enums.ts";

/**
 * Where a learner is in each lesson they opened: the step they reached (0 is the concept, then the three exercises,
 * then the check), whether they finished it, and the items whose solution they asked to see (those do not count as
 * solved). The path, Today and the progress policy read the finished lessons from here. RLS on user_id (0002).
 */
export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The lesson's permanent id in @pylab/curriculum (p1-m1-l1, p1-m1-project). */
    lessonId: text("lesson_id").notNull(),
    /** The furthest step reached: 0 the concept, 1..n the items in order. Never goes back. */
    step: integer("step").notNull().default(0),
    /** Item ids whose solution was shown: they stay unsolved for the learner model. */
    solutionShown: jsonb("solution_shown").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** Tutor hints given per item of this lesson (1..3): the solution may be shown only after the third. */
    hints: jsonb("hints").$type<Record<string, number>>().notNull().default(sql`'{}'::jsonb`),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.lessonId] }),
    index("lesson_progress_user_completed_idx").on(t.userId, t.completedAt),
    check("lesson_progress_step_check", sql`${t.step} >= 0`),
  ],
);

/**
 * An answer to a closed item (multiple choice, predict the output). The key lives in the curriculum on the server,
 * so `correct` is computed there, never sent by the browser. RLS on user_id (0002).
 */
export const itemAnswers = pgTable(
  "item_answers",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    context: text("context", { enum: SUBMISSION_CONTEXTS }).notNull(),
    /** The option picked, 0..3. */
    choice: integer("choice").notNull(),
    correct: boolean("correct").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("item_answers_user_created_idx").on(t.userId, t.createdAt),
    index("item_answers_user_item_idx").on(t.userId, t.itemId),
    check("item_answers_context_check", oneOf(t.context, SUBMISSION_CONTEXTS)),
    check("item_answers_choice_check", sql`${t.choice} between 0 and 3`),
  ],
);
