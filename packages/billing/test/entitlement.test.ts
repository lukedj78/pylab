import { describe, expect, it } from "vitest";
import {
  BETA_CAPS,
  entitlementOf,
  nextChargeAt,
  PLANS,
  planByLookupKey,
  reminderDateFor,
  renewalReminderDue,
  type SubscriptionState,
} from "../src/index.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const sub = (patch: Partial<SubscriptionState> = {}): SubscriptionState => ({
  plan: "monthly",
  status: "active",
  trialEnd: null,
  currentPeriodEnd: day(20),
  cancelAtPeriodEnd: false,
  ...patch,
});

describe("plans", () => {
  it("are found by their Stripe lookup key", () => {
    expect(planByLookupKey("pylab_yearly")).toBe(PLANS.yearly);
    expect(planByLookupKey("nope")).toBeNull();
    expect(planByLookupKey(null)).toBeNull();
  });
});

describe("beta access (invite-only, billing hidden)", () => {
  it("entitles everyone for free, with or without a stored subscription", () => {
    expect(entitlementOf(null, NOW, "beta")).toEqual({
      access: true,
      reason: "beta",
      plan: null,
      caps: BETA_CAPS,
      accessUntil: null,
    });
    expect(entitlementOf(sub({ status: "canceled" }), NOW, "beta")).toMatchObject({ access: true, reason: "beta" });
  });
});

describe("entitlement", () => {
  it("no subscription: no access, the placement test stays free elsewhere", () => {
    expect(entitlementOf(null, NOW)).toMatchObject({ access: false, reason: "none" });
  });

  it("trial: access with the trial cap, until the trial ends", () => {
    const e = entitlementOf(sub({ status: "trialing", trialEnd: day(7) }), NOW);
    expect(e).toMatchObject({ access: true, reason: "trial", caps: { serverRunsPerDay: 200 } });
    expect(e.access && e.accessUntil).toEqual(day(7));
  });

  it("a trial past its end gives nothing, even before Stripe's webhook arrives", () => {
    expect(entitlementOf(sub({ status: "trialing", trialEnd: day(-1) }), NOW)).toMatchObject({
      access: false,
      reason: "ended",
    });
  });

  it("active and past_due give the plan's cap; a cancelled plan keeps access until it ends", () => {
    expect(entitlementOf(sub({ plan: "yearly" }), NOW)).toMatchObject({
      access: true,
      caps: { tutorMessagesPerDay: 50 },
    });
    expect(entitlementOf(sub({ status: "past_due" }), NOW)).toMatchObject({ access: true, reason: "past_due" });
    expect(entitlementOf(sub({ cancelAtPeriodEnd: true }), NOW)).toMatchObject({ access: true, reason: "active" });
    expect(entitlementOf(sub({ cancelAtPeriodEnd: true, currentPeriodEnd: day(-1) }), NOW)).toMatchObject({
      access: false,
      reason: "ended",
    });
  });

  it("canceled, unpaid, incomplete and paused give nothing", () => {
    for (const status of ["canceled", "incomplete_expired", "paused"] as const) {
      expect(entitlementOf(sub({ status }), NOW)).toMatchObject({ access: false, reason: "ended" });
    }
    for (const status of ["unpaid", "incomplete"] as const) {
      expect(entitlementOf(sub({ status }), NOW)).toMatchObject({ access: false, reason: "payment_failed" });
    }
  });
});

describe("renewal reminder", () => {
  it("the next charge is the trial end, then the period end; none after cancelling", () => {
    expect(nextChargeAt(sub({ status: "trialing", trialEnd: day(7) }))).toEqual(day(7));
    expect(nextChargeAt(sub())).toEqual(day(20));
    expect(nextChargeAt(sub({ cancelAtPeriodEnd: true }))).toBeNull();
    expect(nextChargeAt(sub({ status: "canceled" }))).toBeNull();
  });

  it("goes out three days before the charge", () => {
    expect(reminderDateFor(day(20))).toEqual(day(17));
  });

  it("once per charge, never for a cancelled plan or a past charge", () => {
    const s = sub({ currentPeriodEnd: day(3) });
    expect(renewalReminderDue(s, null, NOW)).toEqual(day(3));
    expect(renewalReminderDue(s, day(3), NOW)).toBeNull();
    expect(renewalReminderDue(s, day(-27), NOW)).toEqual(day(3));
    expect(renewalReminderDue(sub({ cancelAtPeriodEnd: true }), null, NOW)).toBeNull();
    expect(renewalReminderDue(sub({ currentPeriodEnd: day(-1) }), null, NOW)).toBeNull();
  });
});
