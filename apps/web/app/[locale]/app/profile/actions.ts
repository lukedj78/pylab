"use server";

import { saveIdentity, skipIdentityStep } from "@pylab/services";
import { currentAccess } from "@/lib/access";

export type ProfileInput = { name: string; username: string; avatar: string };
export type ProfileResult =
  | { ok: true }
  | {
      ok: false;
      error: "session" | "forbidden" | "failed" | "name" | "username" | "avatar" | "taken" | "missing";
      suggestions?: string[];
    };

/**
 * K1 and K3: saves the display name, the username and the avatar of the signed-in person. The user id comes from the
 * verified session, never from the form; an admin seeing the app as the person (support) changes nothing. The first
 * save, from K1, also ends the step.
 */
export async function saveProfileAction(input: ProfileInput): Promise<ProfileResult> {
  const access = await currentAccess().catch(() => null);
  if (!access) return { ok: false, error: "session" };
  if (access.impersonatedBy) return { ok: false, error: "forbidden" };
  try {
    const result = await saveIdentity(
      { userId: access.caller.userId },
      { name: String(input?.name ?? ""), username: String(input?.username ?? ""), avatar: String(input?.avatar ?? "") },
    );
    if (result.ok) return { ok: true };
    return { ok: false, error: result.error, ...(result.suggestions ? { suggestions: result.suggestions } : {}) };
  } catch (error) {
    console.error(`[profile] save failed (${error instanceof Error ? error.name : "error"})`);
    return { ok: false, error: "failed" };
  }
}

/** K1 "Skip for now": the name from the address, a username made from it, the initials. Ends the step. */
export async function skipProfileAction(): Promise<ProfileResult> {
  const access = await currentAccess().catch(() => null);
  if (!access) return { ok: false, error: "session" };
  if (access.impersonatedBy) return { ok: false, error: "forbidden" };
  try {
    const identity = await skipIdentityStep({ userId: access.caller.userId });
    return identity ? { ok: true } : { ok: false, error: "missing" };
  } catch (error) {
    console.error(`[profile] skip failed (${error instanceof Error ? error.name : "error"})`);
    return { ok: false, error: "failed" };
  }
}
