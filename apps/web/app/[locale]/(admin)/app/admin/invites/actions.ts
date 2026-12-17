"use server";

import { readAuthEnv } from "@pylab/config";
import { renderBetaInviteEmail } from "@pylab/email-templates";
import { cleanEmail, createInvite, INVITE_DAYS, revokeInvite } from "@pylab/services";
import { revalidatePath } from "next/cache";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { requirePermission } from "@/lib/access";
import { createEmailSender } from "@/lib/email";
import { inviteLink } from "@/lib/invite-link";

export type CreateInviteState =
  | { status: "idle" }
  | { status: "created"; link: string }
  | { status: "error"; reason: "email" | "send" | "generic" };

function localeOf(formData: FormData) {
  const requested = String(formData.get("locale"));
  return hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
}

/**
 * Sends the invite to the address the admin typed, in the admin's language. Best effort: the invite is already made, so a
 * failed send (Resend down, no key) only tells the admin to pass the link on by hand.
 */
async function mailInvite(email: string, link: string, locale: "en" | "it"): Promise<boolean> {
  try {
    await createEmailSender(readAuthEnv())(await renderBetaInviteEmail(locale, { email }, link, INVITE_DAYS));
    return true;
  } catch (error) {
    console.error("[invites] invite email not sent", error instanceof Error ? error.message : error);
    return false;
  }
}

/** I2: makes a one-time invite (14 days) and hands back its link. The email is required: the invite is never made without it, and is mailed to it. */
export async function createInviteAction(_previous: CreateInviteState, formData: FormData): Promise<CreateInviteState> {
  const locale = localeOf(formData);
  const actor = await requirePermission(locale, { invite: ["manage"] }, "/app/admin/invites");
  const email = String(formData.get("email") ?? "").trim();
  const address = cleanEmail(email);
  if (!address) return { status: "error", reason: "email" };
  try {
    const invite = await createInvite(actor, { email: address });
    revalidatePath(`/${locale}/app/admin/invites`);
    const link = await inviteLink(locale, invite.code);
    // The invite is always sent by email: if the send fails it is revoked, so none is left that nobody received.
    if (!(await mailInvite(address, link, locale))) {
      await revokeInvite(actor, invite.id);
      revalidatePath(`/${locale}/app/admin/invites`);
      return { status: "error", reason: "send" };
    }
    return { status: "created", link };
  } catch {
    return { status: "error", reason: "generic" };
  }
}

/** Stops an invite nobody used yet. */
export async function revokeInviteAction(formData: FormData): Promise<void> {
  const locale = localeOf(formData);
  const actor = await requirePermission(locale, { invite: ["manage"] }, "/app/admin/invites");
  await revokeInvite(actor, String(formData.get("id") ?? ""));
  revalidatePath(`/${locale}/app/admin/invites`);
}
