import { describe, expect, it } from "vitest";
import { billingRepository, type SubscriptionSync } from "../src/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const state = (patch: Partial<SubscriptionSync> = {}): SubscriptionSync => ({
  stripeCustomerId: "cus_a",
  stripeSubscriptionId: "sub_a",
  plan: "monthly",
  status: "trialing",
  trialEnd: new Date("2026-12-17T00:00:00Z"),
  currentPeriodEnd: new Date("2026-12-17T00:00:00Z"),
  cancelAtPeriodEnd: false,
  ...patch,
});

describe("subscriptions", () => {
  it("each person sees and writes only their own", async () => {
    const { db } = await testDatabase();
    await billingRepository.sync(db, USER_A, state(), new Date("2026-12-10T10:00:00Z"));
    expect((await billingRepository.get(db, USER_A))?.status).toBe("trialing");
    expect(await billingRepository.get(db, USER_B)).toBeNull();
    // B cannot take A's subscription id: the unique index refuses it, and B still sees nothing of A.
    await expect(billingRepository.sync(db, USER_B, state(), new Date())).rejects.toThrow();
  });

  it("a late, older event never overwrites a newer state", async () => {
    const { db } = await testDatabase();
    await billingRepository.sync(db, USER_A, state({ status: "active" }), new Date("2026-12-10T10:00:05Z"));
    const kept = await billingRepository.sync(
      db,
      USER_A,
      state({ status: "trialing" }),
      new Date("2026-12-10T10:00:00Z"),
    );
    expect(kept.status).toBe("active");
    const newer = await billingRepository.sync(
      db,
      USER_A,
      state({ status: "canceled" }),
      new Date("2026-12-10T10:01:00Z"),
    );
    expect(newer.status).toBe("canceled");
  });

  it("a new subscription after a cancelled one replaces it, one row per person", async () => {
    const { db } = await testDatabase();
    await billingRepository.sync(db, USER_A, state({ status: "canceled" }), new Date("2026-12-10T10:00:00Z"));
    const row = await billingRepository.sync(
      db,
      USER_A,
      state({ stripeSubscriptionId: "sub_a2", plan: "yearly", status: "active", trialEnd: null }),
      new Date("2026-12-11T10:00:00Z"),
    );
    expect(row).toMatchObject({ stripeSubscriptionId: "sub_a2", plan: "yearly", status: "active" });
  });

  it("an event is claimed once; reminders remember their charge", async () => {
    const { db } = await testDatabase();
    await billingRepository.sync(db, USER_A, state(), new Date());
    expect(await billingRepository.claimEvent(db, USER_A, "evt_1")).toBe(true);
    expect(await billingRepository.claimEvent(db, USER_A, "evt_1")).toBe(false);
    expect(await billingRepository.hasEvent(db, USER_A, "evt_1")).toBe(true);
    expect(await billingRepository.hasEvent(db, USER_B, "evt_1")).toBe(false);
    const charge = new Date("2026-12-17T00:00:00Z");
    await billingRepository.markReminderSent(db, USER_A, charge);
    expect((await billingRepository.get(db, USER_A))?.reminderSentFor).toEqual(charge);
  });
});
