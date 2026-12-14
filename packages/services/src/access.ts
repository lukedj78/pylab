import { type AccessMode, type Entitlement, entitlementOf, type SubscriptionState } from "@pylab/billing";
import { readAccessMode } from "@pylab/config";
import { billingRepository, type Db, getDb, type SubscriptionRow } from "@pylab/db";
import type { Learner } from "./learner.ts";

const stateOf = (row: SubscriptionRow | null): SubscriptionState | null =>
  row && {
    plan: row.plan,
    status: row.status,
    trialEnd: row.trialEnd,
    currentPeriodEnd: row.currentPeriodEnd,
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
  };

export type AccessOptions = { db?: Db; now?: Date; mode?: AccessMode };

/**
 * What the person may use. In the invite-only beta (ACCESS_MODE unset or "beta") every signed-in person is entitled
 * for free and the database is not read: no subscription row, no price, no checkout (PRD Decisions, 3). With
 * ACCESS_MODE=subscription access follows the stored subscription, kept fresh by the payment provider's webhooks.
 */
export async function accessOf(learner: Learner, options: AccessOptions = {}): Promise<Entitlement> {
  const mode = options.mode ?? readAccessMode();
  const now = options.now ?? new Date();
  if (mode === "beta") return entitlementOf(null, now, "beta");
  const row = await billingRepository.get(options.db ?? getDb(), learner.userId);
  return entitlementOf(stateOf(row), now, "subscription");
}

/** Whether billing is shown anywhere in the app: never in beta. Pages and navigation read this, not the env. */
export function billingVisible(mode: AccessMode = readAccessMode()): boolean {
  return mode === "subscription";
}
