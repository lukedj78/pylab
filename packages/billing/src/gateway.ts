import type { PlanId } from "@pylab/contracts";
import type { SubscriptionState } from "./entitlement.ts";

/** A subscription as Stripe reports it, tied to its owner by the `userId` put in its metadata at checkout. */
export type SubscriptionSnapshot = SubscriptionState & {
  userId: string;
  customerId: string;
  subscriptionId: string;
  /** The interface language at checkout, for the reminder email; null for older subscriptions. */
  locale: string | null;
};

/** The Stripe events the app acts on, already verified and translated. Everything else is `ignored`. */
export type BillingEvent =
  | { id: string; created: Date; kind: "subscription.changed"; subscription: SubscriptionSnapshot }
  /** A charge is coming: the end of a trial (with the subscription) or a renewal (by subscription id). */
  | { id: string; created: Date; kind: "renewal.upcoming"; subscription: SubscriptionSnapshot }
  | { id: string; created: Date; kind: "renewal.upcoming"; subscriptionId: string }
  | { id: string; created: Date; kind: "ignored"; type: string };

export type CheckoutInput = {
  userId: string;
  email: string;
  /** The person's Stripe customer from an earlier subscription, reused so invoices stay in one place. */
  customerId: string | null;
  plan: PlanId;
  /** Only for someone who never had a subscription: one trial per person. */
  withTrial: boolean;
  locale: string;
  successUrl: string;
  cancelUrl: string;
};

/**
 * Everything the app asks of the payment provider. Services depend on this port, never on the Stripe SDK, so tests
 * run against a fake and no account is needed until the keys are set.
 */
export interface BillingGateway {
  /** Which provider: `stripe`, or `mock` (no money moves, @pylab/payments-mock). */
  readonly name: string;
  createCheckout(input: CheckoutInput): Promise<{ url: string }>;
  /** After the redirect back from Checkout: who paid, and the subscription it created, if any yet. */
  retrieveCheckout(sessionId: string): Promise<{ userId: string | null; subscription: SubscriptionSnapshot | null }>;
  retrieveSubscription(subscriptionId: string): Promise<SubscriptionSnapshot>;
  /** Cancel at the end of the period (true) or take the cancellation back (false). Never an immediate cancel. */
  setCancelAtPeriodEnd(subscriptionId: string, cancel: boolean): Promise<SubscriptionSnapshot>;
  changePlan(subscriptionId: string, plan: PlanId): Promise<SubscriptionSnapshot>;
  /** Stripe's hosted page for the card and the invoices. */
  createPortal(input: { customerId: string; returnUrl: string; locale: string }): Promise<{ url: string }>;
  /** Verifies the signature (and the timestamp) and translates the event; throws on a bad signature. */
  parseEvent(payload: string, signature: string): BillingEvent;
}

/** Stripe is reachable but the products are not set up: run `pnpm --filter @pylab/billing stripe:setup`. */
export class BillingNotConfiguredError extends Error {
  override name = "BillingNotConfiguredError";
}

/** A webhook that is not Stripe's (bad signature, stale timestamp) or not about a PyLab subscription: answer 400. */
export class BillingEventRejectedError extends Error {
  override name = "BillingEventRejectedError";
}
