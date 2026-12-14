import { createHmac, timingSafeEqual } from "node:crypto";
import {
  type BillingEvent,
  BillingEventRejectedError,
  type BillingGateway,
  PLANS,
  type SubscriptionSnapshot,
  TRIAL_DAYS,
} from "@pylab/billing";
import { type PlanId, planIdSchema, subscriptionStatusSchema } from "@pylab/contracts";

/**
 * A billing gateway that moves no money, the same pattern as Kairos's payments-mock (its ADR-0006): it behaves like
 * Stripe Checkout. `createCheckout` returns the URL of a hosted page (`/api/payments/mock/checkout`, in the app); the
 * person picks how the payment ends there (paid, card declined, abandoned); the page sends the signed webhook to the
 * same handler Stripe reaches, then goes back to the app. Stripe later is the other adapter of the same port,
 * chosen by PAYMENTS_PROVIDER: the service, the tables and the pages stay as they are.
 *
 * No state of its own: a mock subscription is `mock_sub_<userId>`, and its current state is read back from the
 * app's own copy (`store`), then rolled forward as Stripe would (a trial that ended becomes paid, a period that ended
 * renews, a cancelled plan ends). The checkout reference carries the request, signed, so nothing is kept in memory
 * between the two requests (serverless-safe).
 */
export const MOCK_SIGNATURE_HEADER = "x-mock-signature";
const TOLERANCE_SECONDS = 300;
const DAY = 86_400_000;

export type MockOutcome = "paid" | "declined" | "abandoned";

/** Reads a person's subscription as the app stores it (the mock's "provider side"). */
export type MockSubscriptionStore = { get(userId: string): Promise<SubscriptionSnapshot | null> };

type CheckoutClaim = { userId: string; plan: PlanId; withTrial: boolean; locale: string; iat: number };

export type MockBillingGateway = BillingGateway & {
  /** The checkout a reference stands for, or null when the reference was not signed by this gateway. */
  readCheckout(ref: string): CheckoutClaim | null;
  /**
   * What Stripe would send to the webhook when the person ends the checkout: null when nothing changes (declined,
   * abandoned), else the raw body and its signature, for `handleWebhook`.
   */
  simulate(ref: string, outcome: MockOutcome): { payload: string; signature: string } | null;
};

const subscriptionIdOf = (userId: string) => `mock_sub_${userId}`;
const userIdOf = (subscriptionId: string) => {
  if (!subscriptionId.startsWith("mock_sub_")) throw new Error(`${subscriptionId} is not a mock subscription`);
  return subscriptionId.slice("mock_sub_".length);
};

/** One billing period after `from`: a calendar month or year, like Stripe. */
function addPeriod(from: Date, plan: PlanId): Date {
  const d = new Date(from);
  if (PLANS[plan].interval === "year") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

/** The subscription as Stripe would report it at `now`: trials convert, periods renew, cancellations take effect. */
export function rollForward(sub: SubscriptionSnapshot, now: Date): SubscriptionSnapshot {
  let s = { ...sub };
  if (s.status === "trialing" && s.trialEnd && s.trialEnd <= now) {
    if (s.cancelAtPeriodEnd) return { ...s, status: "canceled" };
    s = { ...s, status: "active", currentPeriodEnd: addPeriod(s.trialEnd, s.plan) };
  }
  if (s.status === "active" || s.status === "past_due") {
    if (s.currentPeriodEnd <= now && s.cancelAtPeriodEnd) return { ...s, status: "canceled" };
    let end = s.currentPeriodEnd;
    while (end <= now) end = addPeriod(end, s.plan);
    s = { ...s, status: "active", currentPeriodEnd: end };
  }
  return s;
}

const toJson = (s: SubscriptionSnapshot) => ({
  ...s,
  trialEnd: s.trialEnd?.toISOString() ?? null,
  currentPeriodEnd: s.currentPeriodEnd.toISOString(),
});

function fromJson(raw: Record<string, unknown>): SubscriptionSnapshot {
  if (typeof raw.userId !== "string" || typeof raw.subscriptionId !== "string" || typeof raw.customerId !== "string")
    throw new BillingEventRejectedError("unexpected event");
  return {
    userId: raw.userId,
    customerId: raw.customerId,
    subscriptionId: raw.subscriptionId,
    plan: planIdSchema.parse(raw.plan),
    status: subscriptionStatusSchema.parse(raw.status),
    trialEnd: typeof raw.trialEnd === "string" ? new Date(raw.trialEnd) : null,
    currentPeriodEnd: new Date(String(raw.currentPeriodEnd)),
    cancelAtPeriodEnd: raw.cancelAtPeriodEnd === true,
    locale: typeof raw.locale === "string" ? raw.locale : null,
  };
}

export function createMockBillingGateway(options: {
  /** Signs checkout references and webhooks, like Stripe's endpoint secret. At least 16 characters. */
  secret: string;
  store: MockSubscriptionStore;
  now?: () => Date;
}): MockBillingGateway {
  if (!options.secret || options.secret.length < 16)
    throw new Error("the mock payments secret must be at least 16 characters");
  const now = options.now ?? (() => new Date());
  const hmac = (value: string) => createHmac("sha256", options.secret).update(value).digest("base64url");
  const same = (a: string, b: string) => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
  };
  let counter = 0;

  function readCheckout(ref: string): CheckoutClaim | null {
    const [prefix, body, sig] = ref.split(".");
    if (prefix !== "mock_cs" || !body || !sig || !same(sig, hmac(body))) return null;
    try {
      const claim = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as CheckoutClaim;
      return planIdSchema.safeParse(claim.plan).success && typeof claim.userId === "string" ? claim : null;
    } catch {
      return null;
    }
  }

  async function current(subscriptionId: string): Promise<SubscriptionSnapshot> {
    const sub = await options.store.get(userIdOf(subscriptionId));
    if (!sub || sub.subscriptionId !== subscriptionId) throw new Error(`no mock subscription ${subscriptionId}`);
    return rollForward(sub, now());
  }

  function sign(payload: string) {
    const t = Math.floor(now().getTime() / 1000);
    return `t=${t},v1=${hmac(`${t}.${payload}`)}`;
  }

  return {
    name: "mock",

    async createCheckout(input) {
      const claim: CheckoutClaim = {
        userId: input.userId,
        plan: input.plan,
        withTrial: input.withTrial,
        locale: input.locale,
        iat: now().getTime(),
      };
      const body = Buffer.from(JSON.stringify(claim)).toString("base64url");
      const ref = `mock_cs.${body}.${hmac(body)}`;
      // The test checkout page lives in the app itself, on the origin the person will come back to.
      const url = new URL("/api/payments/mock/checkout", new URL(input.successUrl).origin);
      url.searchParams.set("ref", ref);
      // Stripe fills {CHECKOUT_SESSION_ID} in the success URL; the mock does the same.
      url.searchParams.set("success", input.successUrl.replace("{CHECKOUT_SESSION_ID}", encodeURIComponent(ref)));
      url.searchParams.set("cancel", input.cancelUrl);
      return { url: url.toString() };
    },

    readCheckout,

    simulate(ref, outcome) {
      const claim = readCheckout(ref);
      if (!claim) throw new BillingEventRejectedError("unknown checkout");
      if (outcome !== "paid") return null;
      const at = now();
      const trialEnd = claim.withTrial ? new Date(at.getTime() + TRIAL_DAYS * DAY) : null;
      const subscription: SubscriptionSnapshot = {
        userId: claim.userId,
        customerId: `mock_cus_${claim.userId}`,
        subscriptionId: subscriptionIdOf(claim.userId),
        plan: claim.plan,
        status: claim.withTrial ? "trialing" : "active",
        trialEnd,
        currentPeriodEnd: trialEnd ?? addPeriod(at, claim.plan),
        cancelAtPeriodEnd: false,
        locale: claim.locale,
      };
      const payload = JSON.stringify({
        id: `mock_evt_${at.getTime().toString(36)}${(counter++).toString(36)}`,
        created: at.toISOString(),
        kind: "subscription.changed",
        subscription: toJson(subscription),
      });
      return { payload, signature: sign(payload) };
    },

    async retrieveCheckout(ref) {
      const claim = readCheckout(ref);
      if (!claim) throw new Error("unknown checkout");
      const sub = await options.store.get(claim.userId);
      return { userId: claim.userId, subscription: sub ? rollForward(sub, now()) : null };
    },

    retrieveSubscription: current,

    async setCancelAtPeriodEnd(subscriptionId, cancel) {
      return { ...(await current(subscriptionId)), cancelAtPeriodEnd: cancel };
    },

    async changePlan(subscriptionId, plan) {
      return { ...(await current(subscriptionId)), plan, cancelAtPeriodEnd: false };
    },

    // No card to manage: the portal is the page the person came from.
    async createPortal({ returnUrl }) {
      return { url: returnUrl };
    },

    parseEvent(payload, signature): BillingEvent {
      const parts = Object.fromEntries(signature.split(",").map((p) => p.split("=", 2) as [string, string]));
      const t = Number(parts.t);
      if (!Number.isInteger(t) || !parts.v1) throw new BillingEventRejectedError("missing signature");
      if (Math.abs(now().getTime() / 1000 - t) > TOLERANCE_SECONDS)
        throw new BillingEventRejectedError("signature too old");
      if (!same(parts.v1, hmac(`${t}.${payload}`))) throw new BillingEventRejectedError("bad signature");
      let raw: Record<string, unknown>;
      try {
        raw = JSON.parse(payload) as Record<string, unknown>;
      } catch {
        throw new BillingEventRejectedError("body is not JSON");
      }
      if (raw.kind !== "subscription.changed" || typeof raw.id !== "string" || typeof raw.subscription !== "object")
        throw new BillingEventRejectedError("unexpected event");
      return {
        id: raw.id,
        created: new Date(String(raw.created)),
        kind: "subscription.changed",
        subscription: fromJson(raw.subscription as Record<string, unknown>),
      };
    },
  };
}
