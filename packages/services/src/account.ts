import { type AccountExport, accountRepository, type Db, getDb, type PasskeySummary } from "@pylab/db";
import type { Learner } from "./learner.ts";

/**
 * The person's GDPR rights on their own account (privacy policy, /privacy): a copy of everything stored about them
 * (art. 15 and 20) and the removal of the account with all of it (art. 17). Both act only for the signed-in person.
 */

/** The person's own passkeys, oldest first, for the account page's list (board F1). */
export function listMyPasskeys(learner: Learner, db: Db = getDb()): Promise<PasskeySummary[]> {
  return accountRepository.passkeysOf(db, learner.userId);
}

/** Everything PyLab stores about the person, as one JSON document. Null when the account no longer exists. */
export function exportMyData(learner: Learner, db: Db = getDb()): Promise<AccountExport | null> {
  return accountRepository.exportForUser(db, learner.userId);
}

export type DeleteAccountResult = "deleted" | "confirmation_mismatch" | "not_found";

/**
 * Deletes the person's account and every row of their data, for good. The person confirms by typing their own email
 * address (compared without case or surrounding spaces). A plan that still renews is the caller's to stop first (the
 * page and the action check it with the payment provider): this function does not talk to the provider.
 */
export async function deleteMyAccount(
  learner: Learner & { email: string },
  confirmation: string,
  db: Db = getDb(),
): Promise<DeleteAccountResult> {
  if (confirmation.trim().toLowerCase() !== learner.email.trim().toLowerCase()) return "confirmation_mismatch";
  return (await accountRepository.deleteUser(db, learner.userId)) ? "deleted" : "not_found";
}
