import {
  type Band,
  bandSchema,
  type ItemKind,
  itemKindSchema,
  type LearningPath,
  learningPathSchema,
  type PlanId,
  planIdSchema,
  type SubscriptionStatus,
  subscriptionStatusSchema,
} from "@pylab/contracts";
import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

// The values come from @pylab/contracts, so the database and the application share one list. Drizzle wants a
// non-empty tuple; Zod's options are typed as a plain array.
type Tuple<T> = readonly [T, ...T[]];
export const BANDS = bandSchema.options as unknown as Tuple<Band>;
export const LEARNING_PATHS = learningPathSchema.options as unknown as Tuple<LearningPath>;
export const ITEM_KINDS = itemKindSchema.options as unknown as Tuple<ItemKind>;
export const PLAN_IDS = planIdSchema.options as unknown as Tuple<PlanId>;
export const SUBSCRIPTION_STATUSES = subscriptionStatusSchema.options as unknown as Tuple<SubscriptionStatus>;

/** Where a piece of code was run: practice in the browser (Pyodide), or placement and exams in the server sandbox. */
export const SUBMISSION_CONTEXTS = ["practice", "placement", "exam"] as const;
export type SubmissionContext = (typeof SUBMISSION_CONTEXTS)[number];
export const SUBMISSION_RUNNERS = ["browser", "server"] as const;
export type SubmissionRunner = (typeof SUBMISSION_RUNNERS)[number];

/** How a review went (FSRS ratings), decided by @pylab/review's automatic grading, never by the learner. */
export const REVIEW_GRADES = ["again", "hard", "good", "easy"] as const;
export type ReviewGrade = (typeof REVIEW_GRADES)[number];

/** `<column> in ('a', 'b', …)` for a CHECK constraint: the values are constants of the code, never input. */
export function oneOf(column: AnyPgColumn, values: readonly string[]): SQL {
  return sql`${column} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;
}
