import { subscriptionStatusSchema } from "@pylab/contracts";
import Stripe from "stripe";
import {
  type BillingEvent,
  BillingEventRejectedError,
  type BillingGateway,
  BillingNotConfiguredError,
  type SubscriptionSnapshot,
} from "./gateway.ts";
import { PLANS, planByLookupKey, TRIAL_DAYS } from "./plans.ts";

/**
 * Pinned API version: Stripe rolls the account forward otherwise, and the payloads drift from the types. Taken from
 * stripe@23.3.0's own `esm/apiVersion.js`; bump it together with the SDK, on purpose.
 */
export const STRIPE_API_VERSION = "2026-11-18.endive";

/** Test mode only (founder-playbook D11: personal use, payments in test mode). A live key is refused, not used. */
export function assertTestKey(secretKey: string): void {
  if (!/^(sk|rk)_test_/.test(secretKey)) {
    throw new Error("PyLab runs Stripe in test mode only: STRIPE_SECRET_KEY must start with sk_test_ or rk_test_");
  }
}

export function createStripeClient(secretKey: string): Stripe {
  assertTestKey(secretKey);
  return new Stripe(secretKey, {
    apiVersion: STRIPE_API_VERSION,
    appInfo: { name: "PyLab" },
    maxNetworkRetries: 2,
  });
}

const idOf = (value: string | { id: string }) => (typeof value === "string" ? value : value.id);
const fromUnix = (seconds: number) => new Date(seconds * 1000);

/** Stripe's subscription → the app's snapshot. Throws when it was not made by PyLab's checkout (no userId). */
export function toSnapshot(sub: Stripe.Subscription): SubscriptionSnapshot {
  const userId = sub.metadata?.userId;
  if (!userId)
    throw new BillingEventRejectedError(`subscription ${sub.id} has no userId in its metadata: not created by PyLab`);
  const item = sub.items.data[0];
  if (!item) throw new BillingEventRejectedError(`subscription ${sub.id} has no items`);
  const plan = planByLookupKey(item.price.lookup_key);
  if (!plan) throw new BillingEventRejectedError(`subscription ${sub.id} has a price without a PyLab lookup key`);
  return {
    userId,
    customerId: idOf(sub.customer),
    subscriptionId: sub.id,
    locale: sub.metadata.locale ?? null,
    plan: plan.id,
    status: subscriptionStatusSchema.parse(sub.status),
    trialEnd: sub.trial_end ? fromUnix(sub.trial_end) : null,
    currentPeriodEnd: fromUnix(item.current_period_end),
    // A cancellation from the portal may set `cancel_at` instead of the flag: both mean "ends, no renewal".
    cancelAtPeriodEnd: sub.cancel_at_period_end || sub.cancel_at !== null,
  };
}

/** A verified Stripe event → the app's event. */
export function toBillingEvent(event: Stripe.Event): BillingEvent {
  const base = { id: event.id, created: fromUnix(event.created) };
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return { ...base, kind: "subscription.changed", subscription: toSnapshot(event.data.object) };
    case "customer.subscription.trial_will_end":
      return { ...base, kind: "renewal.upcoming", subscription: toSnapshot(event.data.object) };
    case "invoice.upcoming": {
      const subscription = event.data.object.parent?.subscription_details?.subscription;
      if (!subscription) return { ...base, kind: "ignored", type: event.type };
      return { ...base, kind: "renewal.upcoming", subscriptionId: idOf(subscription) };
    }
    default:
      return { ...base, kind: "ignored", type: event.type };
  }
}

/** The Stripe adapter of the billing port. `client` is injectable so tests can record the calls without a network. */
export function createStripeGateway(options: {
  secretKey: string;
  webhookSecret: string;
  client?: Stripe;
}): BillingGateway {
  const stripe = options.client ?? createStripeClient(options.secretKey);
  const stripeLocale = (locale: string) => (locale === "it" ? "it" : "en");

  async function priceFor(plan: keyof typeof PLANS) {
    const { lookupKey } = PLANS[plan];
    const prices = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
    const price = prices.data[0];
    if (!price) {
      throw new BillingNotConfiguredError(
        `No active Stripe price with lookup key ${lookupKey}: run pnpm --filter @pylab/billing stripe:setup`,
      );
    }
    return price;
  }

  return {
    name: "stripe",

    async createCheckout(input) {
      const price = await priceFor(input.plan);
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: price.id, quantity: 1 }],
        client_reference_id: input.userId,
        ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email }),
        // The card is asked even for the trial, so the plan can renew without a second step; a trial that ends
        // without one is cancelled, never left half-open.
        payment_method_collection: "always",
        subscription_data: {
          metadata: { userId: input.userId, locale: input.locale },
          ...(input.withTrial
            ? { trial_period_days: TRIAL_DAYS, trial_settings: { end_behavior: { missing_payment_method: "cancel" } } }
            : {}),
        },
        metadata: { userId: input.userId },
        locale: stripeLocale(input.locale),
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
      });
      if (!session.url) throw new Error("Stripe returned a checkout session without a url");
      return { url: session.url };
    },

    async retrieveCheckout(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["subscription"] });
      const sub = session.subscription;
      return {
        userId: session.client_reference_id,
        subscription: sub && typeof sub !== "string" ? toSnapshot(sub) : null,
      };
    },

    async retrieveSubscription(subscriptionId) {
      return toSnapshot(await stripe.subscriptions.retrieve(subscriptionId));
    },

    async setCancelAtPeriodEnd(subscriptionId, cancel) {
      return toSnapshot(await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: cancel }));
    },

    async changePlan(subscriptionId, plan) {
      const current = await stripe.subscriptions.retrieve(subscriptionId);
      const item = current.items.data[0];
      if (!item) throw new Error(`subscription ${subscriptionId} has no items`);
      const price = await priceFor(plan);
      const updated = await stripe.subscriptions.update(subscriptionId, {
        items: [{ id: item.id, price: price.id }],
        proration_behavior: "create_prorations",
        // Changing plan also takes back a pending cancellation: the person chose to stay, on another plan.
        cancel_at_period_end: false,
      });
      return toSnapshot(updated);
    },

    async createPortal({ customerId, returnUrl, locale }) {
      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
        locale: stripeLocale(locale),
      });
      return { url: session.url };
    },

    parseEvent(payload, signature) {
      // No tolerance argument: stripe-node 23 then applies its default replay window (300 s). Never pass 0.
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(payload, signature, options.webhookSecret);
      } catch (error) {
        throw new BillingEventRejectedError(error instanceof Error ? error.message : "signature verification failed");
      }
      return toBillingEvent(event);
    },
  };
}
