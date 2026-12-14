import { BillingEventRejectedError, type SubscriptionSnapshot } from "@pylab/billing";
import { describe, expect, it } from "vitest";
import { createMockBillingGateway, rollForward } from "../src/index.ts";

const SECRET = "a-test-secret-of-32-characters!!";
const T0 = new Date("2026-12-11T09:00:00Z");
const day = (n: number) => new Date(T0.getTime() + n * 86_400_000);

function setup(stored: SubscriptionSnapshot | null = null, at = T0) {
  const store = { current: stored, get: async () => store.current };
  let clock = at;
  const gateway = createMockBillingGateway({
    secret: SECRET,
    store,
    now: () => clock,
  });
  return { gateway, store, tick: (d: Date) => (clock = d) };
}

const input = {
  userId: "user-a",
  email: "a@a.test",
  customerId: null,
  plan: "monthly" as const,
  withTrial: true,
  locale: "it",
  successUrl: "https://app.test/it/app/account?session_id={CHECKOUT_SESSION_ID}",
  cancelUrl: "https://app.test/it/app/plans",
};

describe("mock checkout", () => {
  it("returns the app's own test checkout page, with a signed reference", async () => {
    const { gateway } = setup();
    const url = new URL((await gateway.createCheckout(input)).url);
    expect(url.origin + url.pathname).toBe("https://app.test/api/payments/mock/checkout");
    const ref = url.searchParams.get("ref") ?? "";
    expect(gateway.readCheckout(ref)).toMatchObject({ userId: "user-a", plan: "monthly", withTrial: true });
    expect(url.searchParams.get("success")).toContain(`session_id=${encodeURIComponent(ref)}`);
    const [prefix, body, sig] = ref.split(".");
    const forged = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body ?? "", "base64url").toString()), userId: "user-b" }),
    );
    expect(gateway.readCheckout(`${prefix}.${forged.toString("base64url")}.${sig}`)).toBeNull();
    expect(gateway.readCheckout(`${ref.slice(0, -2)}xx`)).toBeNull();
  });

  it("paid: a signed webhook with a 7-day trial; declined or abandoned: nothing", async () => {
    const { gateway } = setup();
    const ref = new URL((await gateway.createCheckout(input)).url).searchParams.get("ref") ?? "";
    expect(gateway.simulate(ref, "declined")).toBeNull();
    expect(gateway.simulate(ref, "abandoned")).toBeNull();
    const webhook = gateway.simulate(ref, "paid");
    if (!webhook) throw new Error("expected a webhook");
    const event = gateway.parseEvent(webhook.payload, webhook.signature);
    expect(event).toMatchObject({
      kind: "subscription.changed",
      subscription: { userId: "user-a", subscriptionId: "mock_sub_user-a", status: "trialing", trialEnd: day(7) },
    });
  });

  it("without the trial the plan is paid at once, for one period", async () => {
    const { gateway } = setup();
    const ref =
      new URL((await gateway.createCheckout({ ...input, plan: "yearly", withTrial: false })).url).searchParams.get(
        "ref",
      ) ?? "";
    const webhook = gateway.simulate(ref, "paid");
    const event = webhook && gateway.parseEvent(webhook.payload, webhook.signature);
    expect(event).toMatchObject({
      subscription: { status: "active", trialEnd: null, currentPeriodEnd: new Date("2027-12-11T09:00:00Z") },
    });
  });

  it("refuses a forged, tampered or stale webhook", async () => {
    const { gateway, tick } = setup();
    const ref = new URL((await gateway.createCheckout(input)).url).searchParams.get("ref") ?? "";
    const webhook = gateway.simulate(ref, "paid");
    if (!webhook) throw new Error("expected a webhook");
    expect(() => gateway.parseEvent(webhook.payload.replace("user-a", "user-b"), webhook.signature)).toThrow(
      BillingEventRejectedError,
    );
    expect(() => gateway.parseEvent(webhook.payload, "t=1,v1=abc")).toThrow(BillingEventRejectedError);
    tick(new Date(T0.getTime() + 10 * 60_000));
    expect(() => gateway.parseEvent(webhook.payload, webhook.signature)).toThrow(/too old/);
    expect(() => gateway.simulate("mock_cs.bad.sig", "paid")).toThrow(BillingEventRejectedError);
  });
});

describe("mock subscription", () => {
  const trial: SubscriptionSnapshot = {
    userId: "user-a",
    customerId: "mock_cus_user-a",
    subscriptionId: "mock_sub_user-a",
    plan: "monthly",
    status: "trialing",
    trialEnd: day(7),
    currentPeriodEnd: day(7),
    cancelAtPeriodEnd: false,
    locale: "it",
  };

  it("rolls forward like Stripe: the trial converts, periods renew, a cancelled plan ends", () => {
    expect(rollForward(trial, day(3))).toEqual(trial);
    expect(rollForward(trial, day(8))).toMatchObject({
      status: "active",
      currentPeriodEnd: new Date("2027-01-18T09:00:00Z"),
    });
    expect(rollForward(trial, day(70))).toMatchObject({
      status: "active",
      currentPeriodEnd: new Date("2027-03-18T09:00:00Z"),
    });
    expect(rollForward({ ...trial, cancelAtPeriodEnd: true }, day(8))).toMatchObject({ status: "canceled" });
    const active = rollForward(trial, day(8));
    expect(rollForward({ ...active, cancelAtPeriodEnd: true }, day(60))).toMatchObject({ status: "canceled" });
  });

  it("cancel, resume and change plan act on the stored state", async () => {
    const { gateway } = setup(trial);
    expect(await gateway.setCancelAtPeriodEnd("mock_sub_user-a", true)).toMatchObject({ cancelAtPeriodEnd: true });
    expect(await gateway.changePlan("mock_sub_user-a", "yearly")).toMatchObject({
      plan: "yearly",
      cancelAtPeriodEnd: false,
    });
    await expect(gateway.retrieveSubscription("mock_sub_user-b")).rejects.toThrow();
    await expect(gateway.retrieveSubscription("sub_real")).rejects.toThrow();
  });

  it("refuses a short secret", () => {
    expect(() => createMockBillingGateway({ secret: "short", store: { get: async () => null } })).toThrow();
  });
});
