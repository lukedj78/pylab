import type { PlanId } from "@pylab/contracts";

export type Plan = {
  id: PlanId;
  /** Price in euro cents, VAT included. Placeholder: prices are decided when PyLab opens to the public (PRD Open questions). */
  amountCents: number;
  interval: "month" | "year";
  /** The Stripe price is found by this lookup key, so no price id lives in the environment. */
  lookupKey: string;
  /** Per-person daily cap on server sandbox runs (placement, exams and practice fallbacks). */
  serverRunsPerDay: number;
  /** Per-person daily cap on tutor messages (hints and traceback explanations). */
  tutorMessagesPerDay: number;
};

export const PLANS: Record<PlanId, Plan> = {
  monthly: {
    id: "monthly",
    amountCents: 999,
    interval: "month",
    lookupKey: "pylab_monthly",
    serverRunsPerDay: 200,
    tutorMessagesPerDay: 50,
  },
  yearly: {
    id: "yearly",
    amountCents: 7900,
    interval: "year",
    lookupKey: "pylab_yearly",
    serverRunsPerDay: 200,
    tutorMessagesPerDay: 50,
  },
};

/**
 * The invite-only beta (PRD Decisions, 3): every account has the full product for free, with the caps of a paid plan.
 * No subscription row is written and no price is shown; the gateway is off (PAYMENTS_PROVIDER=none).
 */
export const BETA_CAPS = { serverRunsPerDay: 200, tutorMessagesPerDay: 50 } as const;

/** Free trial length once billing opens. One trial per person, ever. */
export const TRIAL_DAYS = 7;

/** The renewal reminder goes out this many days before a charge. */
export const RENEWAL_REMINDER_DAYS = 3;

export function planByLookupKey(lookupKey: string | null | undefined): Plan | null {
  return Object.values(PLANS).find((p) => p.lookupKey === lookupKey) ?? null;
}
