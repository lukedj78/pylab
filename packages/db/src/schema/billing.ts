import { boolean, check, index, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { oneOf, PLAN_IDS, SUBSCRIPTION_STATUSES } from "./enums.ts";

/**
 * The person's subscription, mirrored from Stripe (Stripe stays the source of truth; webhooks and the actions keep
 * this copy fresh). One row per person: a new subscription replaces the old one, and the row outliving a cancelled
 * plan is what tells a returning person they already had their trial. RLS on user_id (0001).
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    stripeCustomerId: text("stripe_customer_id").notNull(),
    stripeSubscriptionId: text("stripe_subscription_id").notNull(),
    plan: text("plan", { enum: PLAN_IDS }).notNull(),
    status: text("status", { enum: SUBSCRIPTION_STATUSES }).notNull(),
    trialEnd: timestamp("trial_end", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }).notNull(),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    /** The charge the last renewal reminder was sent for: one email per charge, however often Stripe retries. */
    reminderSentFor: timestamp("reminder_sent_for", { withTimezone: true }),
    /** When Stripe produced the state stored here: an older event arriving late never overwrites a newer one. */
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("subscriptions_stripe_subscription_idx").on(t.stripeSubscriptionId),
    check("subscriptions_plan_check", oneOf(t.plan, PLAN_IDS)),
    check("subscriptions_status_check", oneOf(t.status, SUBSCRIPTION_STATUSES)),
  ],
);

/** Stripe events already handled, so a retried webhook does nothing twice. RLS on user_id (0001). */
export const billingEvents = pgTable(
  "billing_events",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.eventId] }), index("billing_events_processed_idx").on(t.processedAt)],
);
