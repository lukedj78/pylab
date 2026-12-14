"use server";

import { type AcceptInviteResult, acceptInvite } from "@pylab/services";

/**
 * The invite page's step before the code is asked for (A4): the invite is used for this address, which may then open
 * an account. Better Auth's hooks check that again when the code is asked for and when the account is made.
 */
export async function acceptInviteAction(code: string, email: string): Promise<AcceptInviteResult> {
  if (typeof code !== "string" || typeof email !== "string") return "invalid";
  return acceptInvite(code, email);
}
