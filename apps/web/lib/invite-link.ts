import "server-only";
import { headers } from "next/headers";

/** The public origin of this request, for the link to copy: BETTER_AUTH_URL's host in production, else the request's. */
async function origin(): Promise<string> {
  const configured = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** The link an invitee opens. Built only for admin pages and actions: it carries the secret code. */
export async function inviteLink(locale: string, code: string): Promise<string> {
  return `${await origin()}/${locale}/invite/${code}`;
}
