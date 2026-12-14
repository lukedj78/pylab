"use server";

import { createInvite, revokeInvite } from "@pylab/services";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { requirePermission } from "@/lib/access";

export type CreateInviteState =
  | { status: "idle" }
  | { status: "created"; link: string }
  | { status: "error"; reason: "email" | "generic" };

function localeOf(formData: FormData) {
  const requested = String(formData.get("locale"));
  return hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
}

/** The public origin of this request, for the link to copy: BETTER_AUTH_URL's host in production, else the request's. */
async function origin(): Promise<string> {
  const configured = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** I2: makes a one-time invite (14 days) and hands back its link. The email is optional, a note for the admins. */
export async function createInviteAction(_previous: CreateInviteState, formData: FormData): Promise<CreateInviteState> {
  const locale = localeOf(formData);
  const actor = await requirePermission(locale, { invite: ["manage"] }, "/app/admin/invites");
  const email = String(formData.get("email") ?? "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: "error", reason: "email" };
  try {
    const invite = await createInvite(actor, { email });
    revalidatePath(`/${locale}/app/admin/invites`);
    return { status: "created", link: `${await origin()}/${locale}/invite/${invite.code}` };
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
