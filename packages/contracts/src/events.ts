import { z } from "zod";
import type { PlanId, SubscriptionStatus } from "./billing.ts";
import type { Band, ItemKind, Skill } from "./levels.ts";
import { aiModuleIdSchema } from "./track.ts";

/**
 * Product events (PRD §Measurement): the activation funnel (placement → first session), retention (D7, D30) and the
 * exams. Every event is tied to the person by their user id, never by email or name, and its properties carry ids,
 * counts and levels only: never the learner's code, answers or item content.
 */
export type ProductEvents = {
  /** The placement test is scored (the results screen). */
  placement_completed: {
    overall: Band;
    skills: Partial<Record<Skill, Band>>;
    duration_seconds: number;
    locale: string;
  };
  /** The end of each daily session (its summary is reached). The first one after placement is activation. */
  session_completed: { sessionId: string; seconds: number; first: boolean };
  /** A practice or exam submission ran against its tests. */
  exercise_submitted: {
    itemId: string;
    kind: ItemKind;
    passed: boolean;
    testsPassed: number;
    testsTotal: number;
    context: "practice" | "placement" | "exam";
  };
  /** The learner asked the tutor for a hint (graduated: 1 is the lightest). */
  hint_requested: { itemId: string; level: number };
  /** A level-up exam attempt starts (not when one in progress is resumed). */
  exam_started: { target: Band; retake: boolean; locale: string };
  /** The level-up is passed; `completes_scale` for the P5 exam, which has no band above it (its target is P5 too). */
  exam_passed: { target: Band; retake: boolean; duration_seconds: number; locale: string; completes_scale: boolean };
  /** A subscription gives access for the first time (only once billing is open to the public). */
  subscription_started: { plan: PlanId; trial: boolean; status: SubscriptionStatus };
  /** The subscription is cancelled. */
  subscription_cancelled: { plan: PlanId; trial: boolean; atPeriodEnd: boolean; status: SubscriptionStatus };
  /** Traffic: a page seen in the browser. The path only, with ids replaced, never the query string. */
  page_view: ClientEvent["properties"];
} & AiTrackEvents;

const id = z.string().min(1).max(64);
const count = z.number().int().min(0);

/**
 * The "Python for AI" track's events (PRD §Measurement, Decisions 8, #21): ids, counts and outcomes only, never an
 * item's text, the learner's code or the model's words. Strict, so a property nobody planned is refused by name.
 */
export const aiTrackEventSchemas = {
  /** The learner opens the track for the first time (a lesson of it, from the opening screen, Percorso or Today). Once per learner. */
  track_opened: z.strictObject({ track: z.literal("ai"), lessonId: id }),
  /** A lesson or project of the track is finished for the first time. */
  ai_lesson_completed: z.strictObject({
    lessonId: id,
    moduleId: aiModuleIdSchema,
    /** 1-based place in the module, out of its planned steps. */
    position: count,
    of: count,
    project: z.boolean(),
    seconds: count,
  }),
  /** An attempt at the AI exam's final project starts (#20). */
  ai_project_started: z.strictObject({ attemptId: id, retake: z.boolean() }),
  /** The final project is handed in and graded by its tests (#20); `costCents` is the real model's spend, in euro cents. */
  ai_project_submitted: z.strictObject({
    attemptId: id,
    passed: z.boolean(),
    testsPassed: count,
    testsTotal: count,
    modelCalls: count,
    costCents: count,
  }),
  /** The AI exam is passed (#20). */
  ai_exam_passed: z.strictObject({ attemptId: id, retake: z.boolean(), duration_seconds: count }),
} as const;

export type AiTrackEvents = { [E in keyof typeof aiTrackEventSchemas]: z.infer<(typeof aiTrackEventSchemas)[E]> };

export type ProductEventName = keyof ProductEvents;

/**
 * What the browser may send (`/api/analytics`). Only traffic: the product events above are fired on the server,
 * where the action happened, so a browser can neither fake nor forget them.
 */
export const clientEventSchema = z.object({
  event: z.literal("page_view"),
  properties: z.object({
    path: z
      .string()
      .max(300)
      .regex(/^\/[^?#\s]*$/),
    referrer: z.string().max(200).nullable(),
    locale: z.string().max(10).nullable(),
  }),
});
export type ClientEvent = z.infer<typeof clientEventSchema>;
