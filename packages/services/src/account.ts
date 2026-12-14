import { type Band, bandOf, type Skill } from "@pylab/contracts";
import { type AccountExport, accountRepository, type Db, getDb, type PasskeySummary } from "@pylab/db";
import type { Learner } from "./learner.ts";
import { placementEstimate } from "./placement.ts";

/**
 * The person's GDPR rights on their own account (privacy policy, /privacy): a copy of everything stored about them
 * (art. 15 and 20) and the removal of the account with all of it (art. 17). Both act only for the signed-in person.
 */

/** The person's own passkeys, oldest first, for the account page's list (board F1). */
export function listMyPasskeys(learner: Learner, db: Db = getDb()): Promise<PasskeySummary[]> {
  return accountRepository.passkeysOf(db, learner.userId);
}

/** The estimate one finished placement test gave, as the result page showed it (always an estimate). */
export type PlacementEstimateRecord = {
  attemptId: string;
  finishedAt: string | null;
  /** Null when the estimate could not be read back (the stored answers are still in data.placement_responses). */
  overall: { score: number; band: Band } | null;
  skills: Partial<Record<Skill, { score: number; band: Band; answered: number }>>;
};

/**
 * Everything PyLab stores about the person, as one JSON document (board F2): the stored rows (progress, submitted
 * code, answers, exams...) and, read back from them, the estimate each finished placement test gave, oldest first,
 * so the history of retakes is readable without the engine. Null when the account no longer exists.
 */
export type MyDataExport = AccountExport & { placementEstimates: PlacementEstimateRecord[] };

const isoOf = (value: unknown): string | null =>
  value instanceof Date ? value.toISOString() : typeof value === "string" ? new Date(value).toISOString() : null;

export async function exportMyData(learner: Learner, db: Db = getDb()): Promise<MyDataExport | null> {
  const stored = await accountRepository.exportForUser(db, learner.userId);
  if (!stored) return null;
  const finished = stored.data.placement_attempts
    .map((row) => ({ id: String(row.id), finishedAt: isoOf(row.finished_at) }))
    .filter((row) => row.finishedAt !== null)
    .sort((a, b) => (a.finishedAt ?? "").localeCompare(b.finishedAt ?? ""));
  const placementEstimates: PlacementEstimateRecord[] = [];
  for (const attempt of finished) {
    // One attempt that cannot be read back never costs the person the whole file.
    const result = await placementEstimate(learner, attempt.id, { db }).catch(() => null);
    if (!result) {
      placementEstimates.push({ attemptId: attempt.id, finishedAt: attempt.finishedAt, overall: null, skills: {} });
      continue;
    }
    const skills: PlacementEstimateRecord["skills"] = {};
    for (const [skill, estimate] of Object.entries(result.skills) as [Skill, (typeof result.skills)[Skill]][]) {
      skills[skill] = { score: estimate.score, band: bandOf(estimate.score), answered: estimate.answered };
    }
    placementEstimates.push({ attemptId: attempt.id, finishedAt: attempt.finishedAt, overall: result.overall, skills });
  }
  return { ...stored, placementEstimates };
}

/**
 * The word typed to confirm deletion (board F2), in the interface's language: ELIMINA in Italian, DELETE in English.
 * Either is accepted whatever the language, in any letter case, without surrounding spaces.
 */
export const DELETE_CONFIRMATION = { en: "DELETE", it: "ELIMINA" } as const;

export function isDeleteConfirmation(typed: string): boolean {
  const word = typed.trim().toUpperCase();
  return Object.values(DELETE_CONFIRMATION).some((expected) => expected === word);
}

export type DeleteAccountResult = "deleted" | "confirmation_mismatch" | "not_found";

/**
 * Deletes the person's account and every row of their data, for good: profile, progress, submitted code, answers,
 * exams, review cards, sessions and passkeys (ON DELETE CASCADE, accountRepository.deleteUser). The person confirms
 * by typing the confirmation word (isDeleteConfirmation). A plan that still renews is the caller's to stop first: in
 * the beta there is none, and this function does not talk to the payment provider.
 */
export async function deleteMyAccount(
  learner: Learner,
  confirmation: string,
  db: Db = getDb(),
): Promise<DeleteAccountResult> {
  if (!isDeleteConfirmation(confirmation)) return "confirmation_mismatch";
  return (await accountRepository.deleteUser(db, learner.userId)) ? "deleted" : "not_found";
}
