import type { PlanId, SubscriptionStatus } from "@pylab/contracts";
import { and, eq, lte, sql } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { user } from "../schema/auth.ts";
import { billingEvents, subscriptions } from "../schema/billing.ts";

export type SubscriptionRow = typeof subscriptions.$inferSelect;

/** Stripe's state of a subscription, as the billing gateway reports it. */
export type SubscriptionSync = {
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  plan: PlanId;
  status: SubscriptionStatus;
  trialEnd: Date | null;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
};

export const billingRepository = {
  /** The person's subscription (current, or the last one they had), or null when they never subscribed. */
  get: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
      return row ?? null;
    }),

  /**
   * Stores Stripe's state as of `syncedAt`. An older state arriving late (webhooks are not ordered) changes nothing
   * and returns the stored row. A different subscription id (a new plan after a cancelled one) replaces the old row.
   */
  sync: (db: Db, userId: string, state: SubscriptionSync, syncedAt: Date) =>
    withUser(db, userId, async (tx) => {
      const values = { ...state, userId, syncedAt, updatedAt: new Date() };
      const [row] = await tx
        .insert(subscriptions)
        .values(values)
        .onConflictDoUpdate({
          target: subscriptions.userId,
          set: values,
          setWhere: lte(subscriptions.syncedAt, syncedAt),
        })
        .returning();
      if (row) return row;
      const [current] = await tx.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
      if (!current) throw new Error("subscription sync returned no row");
      return current;
    }),

  /** Records that the renewal reminder for the charge at `chargeAt` went out. */
  markReminderSent: (db: Db, userId: string, chargeAt: Date) =>
    withUser(db, userId, async (tx) => {
      await tx
        .update(subscriptions)
        .set({ reminderSentFor: chargeAt, updatedAt: new Date() })
        .where(eq(subscriptions.userId, userId));
    }),

  /**
   * Claims a Stripe event for processing: true the first time, false when it was already handled. Call it in the
   * same request as the work, after the work succeeded, so a failure lets Stripe's retry run it again.
   */
  claimEvent: (db: Db, userId: string, eventId: string) =>
    withUser(db, userId, async (tx) => {
      const inserted = await tx
        .insert(billingEvents)
        .values({ userId, eventId })
        .onConflictDoNothing()
        .returning({ eventId: billingEvents.eventId });
      return inserted.length > 0;
    }),

  /** Whether the event was already handled. */
  hasEvent: (db: Db, userId: string, eventId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select({ one: sql<number>`1` })
        .from(billingEvents)
        .where(and(eq(billingEvents.userId, userId), eq(billingEvents.eventId, eventId)))
        .limit(1);
      return row !== undefined;
    }),

  /** Where to send the person's billing emails. */
  contact: (db: Db, userId: string) =>
    withUser(db, userId, async (tx) => {
      const [row] = await tx
        .select({ name: user.name, email: user.email })
        .from(user)
        .where(eq(user.id, userId))
        .limit(1);
      return row ?? null;
    }),
};
