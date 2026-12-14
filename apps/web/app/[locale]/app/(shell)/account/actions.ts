"use server";

import { deleteMyAccount } from "@pylab/services";
import { currentAccess } from "@/lib/access";

export type DeleteAccountResult = { ok: true } | { ok: false; error: "session" | "mismatch" | "forbidden" | "failed" };

/**
 * GDPR art. 17 (board F2): the person deletes their own account after typing the confirmation word (ELIMINA, or
 * DELETE in English). The account and all its rows go (profile, progress, code, passkeys, sessions). The cookies are
 * not touched here: a server action that sets cookies re-renders the page, which would leave for sign-in before the
 * dialog's success state shows. The session they name no longer exists; the dialog signs out (clearing them) as it
 * takes the person home. The user id comes from the verified session; an admin seeing the app as the person (support)
 * cannot do it.
 */
export async function deleteAccountAction(confirmation: string): Promise<DeleteAccountResult> {
  const access = await currentAccess().catch(() => null);
  if (!access) return { ok: false, error: "session" };
  if (access.impersonatedBy) return { ok: false, error: "forbidden" };
  try {
    const result = await deleteMyAccount({ userId: access.caller.userId }, String(confirmation ?? ""));
    if (result === "confirmation_mismatch") return { ok: false, error: "mismatch" };
  } catch (error) {
    console.error(`[account] delete failed (${error instanceof Error ? error.name : "error"})`);
    return { ok: false, error: "failed" };
  }
  return { ok: true };
}
