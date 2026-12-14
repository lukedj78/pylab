import type { PlanId, SubscriptionStatus } from "@pylab/contracts";
import { BETA_CAPS, PLANS, RENEWAL_REMINDER_DAYS } from "./plans.ts";

/** What the app keeps about a person's subscription: the subset of Stripe's object that decides access. */
export type SubscriptionState = {
  plan: PlanId;
  status: SubscriptionStatus;
  trialEnd: Date | null;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
};

export type Caps = { serverRunsPerDay: number; tutorMessagesPerDay: number };

/**
 * How access is decided. "beta": billing is hidden and every account is entitled for free (the invite-only beta).
 * "subscription": access follows the stored subscription, once PyLab opens to the public.
 */
export type AccessMode = "beta" | "subscription";

export type Entitlement =
  | { access: false; reason: "none" | "ended" | "payment_failed"; plan: PlanId | null }
  | { access: true; reason: "beta"; plan: null; caps: Caps; accessUntil: null }
  | {
      access: true;
      reason: "trial" | "active" | "past_due";
      plan: PlanId;
      caps: Caps;
      /** When access stops unless the plan renews: end of trial or of the paid period. */
      accessUntil: Date;
    };

export const BETA_ENTITLEMENT: Entitlement = {
  access: true,
  reason: "beta",
  plan: null,
  caps: BETA_CAPS,
  accessUntil: null,
};

/**
 * Whether a person may use the path, the tutor and the exams (the placement test is always free). In beta mode
 * everyone is entitled, whatever is stored. Otherwise `trialing` and `active` give access; `past_due` keeps it while
 * Stripe retries the card; everything else does not. A trial whose end has passed gives nothing.
 */
export function entitlementOf(
  sub: SubscriptionState | null,
  now: Date = new Date(),
  mode: AccessMode = "subscription",
): Entitlement {
  if (mode === "beta") return BETA_ENTITLEMENT;
  if (!sub) return { access: false, reason: "none", plan: null };
  const caps = capsOf(sub.plan);
  if (sub.cancelAtPeriodEnd && sub.status !== "trialing" && sub.currentPeriodEnd <= now)
    return { access: false, reason: "ended", plan: sub.plan };
  switch (sub.status) {
    case "trialing":
      if (sub.trialEnd && sub.trialEnd <= now) return { access: false, reason: "ended", plan: sub.plan };
      return { access: true, reason: "trial", plan: sub.plan, caps, accessUntil: sub.trialEnd ?? sub.currentPeriodEnd };
    case "active":
    case "past_due":
      return { access: true, reason: sub.status, plan: sub.plan, caps, accessUntil: sub.currentPeriodEnd };
    case "incomplete":
    case "unpaid":
      return { access: false, reason: "payment_failed", plan: sub.plan };
    default:
      return { access: false, reason: "ended", plan: sub.plan };
  }
}

function capsOf(plan: PlanId): Caps {
  const { serverRunsPerDay, tutorMessagesPerDay } = PLANS[plan];
  return { serverRunsPerDay, tutorMessagesPerDay };
}

/**
 * The next charge, if one is coming: the end of the trial or of the paid period. None once the person has
 * cancelled (the plan just ends) or when the subscription no longer renews.
 */
export function nextChargeAt(sub: SubscriptionState | null): Date | null {
  if (!sub || sub.cancelAtPeriodEnd) return null;
  if (sub.status === "trialing") return sub.trialEnd ?? sub.currentPeriodEnd;
  if (sub.status === "active" || sub.status === "past_due") return sub.currentPeriodEnd;
  return null;
}

/** The day the reminder goes out for a charge: RENEWAL_REMINDER_DAYS before it. */
export function reminderDateFor(chargeAt: Date): Date {
  return new Date(chargeAt.getTime() - RENEWAL_REMINDER_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Whether to send the renewal reminder now, for the charge the provider just announced. A charge must be coming and
 * no reminder may have gone out for this very charge: webhooks are retried, a person gets one email per charge.
 */
export function renewalReminderDue(
  sub: SubscriptionState | null,
  reminderSentFor: Date | null,
  now: Date = new Date(),
): Date | null {
  const chargeAt = nextChargeAt(sub);
  if (!chargeAt || chargeAt <= now) return null;
  if (reminderSentFor && reminderSentFor.getTime() === chargeAt.getTime()) return null;
  return chargeAt;
}
