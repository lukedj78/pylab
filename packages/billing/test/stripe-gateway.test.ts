import Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import { assertTestKey, BillingEventRejectedError, createStripeGateway, toSnapshot } from "../src/index.ts";

const WEBHOOK_SECRET = "whsec_test_secret";
const stripe = new Stripe("sk_test_fake", { apiVersion: "2026-11-18.endive" });

function stripeSubscription(patch: Record<string, unknown> = {}) {
  return {
    id: "sub_1",
    object: "subscription",
    customer: "cus_1",
    status: "trialing",
    trial_end: 1_766_000_000,
    cancel_at_period_end: false,
    cancel_at: null,
    metadata: { userId: "user-a" },
    items: {
      object: "list",
      data: [{ id: "si_1", current_period_end: 1_766_000_000, price: { id: "price_m", lookup_key: "pylab_monthly" } }],
    },
    ...patch,
  } as unknown as Stripe.Subscription;
}

function signed(event: Record<string, unknown>) {
  const payload = JSON.stringify({ object: "event", created: 1_765_000_000, ...event });
  return { payload, signature: stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET }) };
}

describe("test mode only", () => {
  it("refuses a live key", () => {
    expect(() => assertTestKey("sk_live_123")).toThrow(/test mode only/);
    expect(() => assertTestKey("sk_test_123")).not.toThrow();
    expect(() => createStripeGateway({ secretKey: "sk_live_123", webhookSecret: WEBHOOK_SECRET })).toThrow();
  });
});

describe("snapshot", () => {
  it("maps Stripe's subscription, owner from metadata, plan from the lookup key", () => {
    expect(toSnapshot(stripeSubscription())).toEqual({
      userId: "user-a",
      customerId: "cus_1",
      subscriptionId: "sub_1",
      locale: null,
      plan: "monthly",
      status: "trialing",
      trialEnd: new Date(1_766_000_000_000),
      currentPeriodEnd: new Date(1_766_000_000_000),
      cancelAtPeriodEnd: false,
    });
  });

  it("a cancel_at from the portal counts as cancelled at period end", () => {
    expect(toSnapshot(stripeSubscription({ cancel_at: 1_766_000_000 })).cancelAtPeriodEnd).toBe(true);
  });

  it("refuses a subscription PyLab did not create", () => {
    expect(() => toSnapshot(stripeSubscription({ metadata: {} }))).toThrow(BillingEventRejectedError);
    const foreignPrice = {
      object: "list",
      data: [{ id: "si", current_period_end: 1, price: { lookup_key: "other" } }],
    };
    expect(() => toSnapshot(stripeSubscription({ items: foreignPrice }))).toThrow(/lookup key/);
  });
});

describe("webhook events", () => {
  const gateway = createStripeGateway({ secretKey: "sk_test_fake", webhookSecret: WEBHOOK_SECRET, client: stripe });

  it("verifies the signature and translates a subscription change", () => {
    const { payload, signature } = signed({
      id: "evt_1",
      type: "customer.subscription.updated",
      data: { object: stripeSubscription({ status: "active" }) },
    });
    const event = gateway.parseEvent(payload, signature);
    expect(event).toMatchObject({ id: "evt_1", kind: "subscription.changed", subscription: { status: "active" } });
  });

  it("refuses a forged or tampered event", () => {
    const { payload, signature } = signed({ id: "evt_2", type: "customer.subscription.updated", data: { object: {} } });
    expect(() => gateway.parseEvent(payload.replace("evt_2", "evt_3"), signature)).toThrow();
    expect(() => gateway.parseEvent(payload, "t=1,v1=bad")).toThrow(BillingEventRejectedError);
  });

  it("trial_will_end and invoice.upcoming announce a charge", () => {
    const trial = signed({
      id: "evt_t",
      type: "customer.subscription.trial_will_end",
      data: { object: stripeSubscription() },
    });
    expect(gateway.parseEvent(trial.payload, trial.signature)).toMatchObject({
      kind: "renewal.upcoming",
      subscription: { subscriptionId: "sub_1" },
    });
    const invoice = signed({
      id: "evt_i",
      type: "invoice.upcoming",
      data: { object: { object: "invoice", parent: { subscription_details: { subscription: "sub_9" } } } },
    });
    expect(gateway.parseEvent(invoice.payload, invoice.signature)).toMatchObject({
      kind: "renewal.upcoming",
      subscriptionId: "sub_9",
    });
  });

  it("other events are ignored", () => {
    const { payload, signature } = signed({ id: "evt_x", type: "charge.succeeded", data: { object: {} } });
    expect(gateway.parseEvent(payload, signature)).toMatchObject({ kind: "ignored", type: "charge.succeeded" });
  });
});

describe("checkout", () => {
  function fakeClient() {
    const create = vi.fn(async (_params: Stripe.Checkout.SessionCreateParams) => ({
      url: "https://checkout.stripe.test/s",
    }));
    const list = vi.fn(async (_params: Stripe.PriceListParams) => ({ data: [{ id: "price_y" }] }));
    const client = { prices: { list }, checkout: { sessions: { create } } } as unknown as Stripe;
    return { client, create, list };
  }
  const input = {
    userId: "user-a",
    email: "anna@a.test",
    customerId: null,
    plan: "yearly" as const,
    withTrial: true,
    locale: "it",
    successUrl: "https://app.test/ok",
    cancelUrl: "https://app.test/plans",
  };

  it("a first subscription gets the 7-day trial, tied to the user", async () => {
    const { client, create, list } = fakeClient();
    const gateway = createStripeGateway({ secretKey: "sk_test_fake", webhookSecret: WEBHOOK_SECRET, client });
    expect(await gateway.createCheckout(input)).toEqual({ url: "https://checkout.stripe.test/s" });
    expect(list.mock.calls[0]?.[0]).toMatchObject({ lookup_keys: ["pylab_yearly"], active: true });
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      mode: "subscription",
      line_items: [{ price: "price_y", quantity: 1 }],
      client_reference_id: "user-a",
      customer_email: "anna@a.test",
      locale: "it",
      subscription_data: { metadata: { userId: "user-a", locale: "it" }, trial_period_days: 7 },
    });
  });

  it("no second trial, and the earlier customer is reused", async () => {
    const { client, create } = fakeClient();
    const gateway = createStripeGateway({ secretKey: "sk_test_fake", webhookSecret: WEBHOOK_SECRET, client });
    await gateway.createCheckout({ ...input, withTrial: false, customerId: "cus_1" });
    const params = create.mock.calls[0]?.[0];
    expect(params?.subscription_data).toEqual({ metadata: { userId: "user-a", locale: "it" } });
    expect(params).toMatchObject({ customer: "cus_1" });
    expect(params).not.toHaveProperty("customer_email");
  });

  it("says how to fix a missing price", async () => {
    const client = { prices: { list: async () => ({ data: [] }) } } as unknown as Stripe;
    const gateway = createStripeGateway({ secretKey: "sk_test_fake", webhookSecret: WEBHOOK_SECRET, client });
    await expect(gateway.createCheckout(input)).rejects.toThrow(/stripe:setup/);
  });
});
