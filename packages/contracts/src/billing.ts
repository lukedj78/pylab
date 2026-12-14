import { z } from "zod";

/**
 * The plans PyLab may sell once it opens to the public. Prices and caps live in @pylab/billing; this is only the shared
 * vocabulary. During the invite-only beta nothing is sold: every account gets the free "beta" entitlement
 * (PRD Decisions, 3) and no subscription row is written.
 */
export const planIdSchema = z.enum(["monthly", "yearly"]);
export type PlanId = z.infer<typeof planIdSchema>;

/** Stripe's subscription statuses, as stored. Only `trialing`, `active` and `past_due` give access. */
export const subscriptionStatusSchema = z.enum([
  "trialing",
  "active",
  "past_due",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "unpaid",
  "paused",
]);
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;
