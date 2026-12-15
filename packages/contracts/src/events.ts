import { z } from "zod";
import type { PlanId, SubscriptionStatus } from "./billing.ts";
import type { Band, ItemKind, Skill } from "./levels.ts";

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
};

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
