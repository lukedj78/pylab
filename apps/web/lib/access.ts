import "server-only";
import { type Access, ensureRootAdmin, getAccess, type Permissions, roleCan } from "@pylab/auth";
import { readAdminEnv } from "@pylab/config";
import { getDb } from "@pylab/db";
import type { AdminActor } from "@pylab/services";
import { headers } from "next/headers";
import { forbidden } from "next/navigation";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { getAuth } from "./auth";

/**
 * The verified access of this request (caller, role, impersonation), or null without a valid session. Memoised per
 * request: one session read for the layout, the gate and the page.
 */
export const currentAccess = cache(async (): Promise<Access | null> => {
  // headers() first: it marks the route dynamic before anything reads the auth env, so `next build` never needs it.
  const requestHeaders = await headers();
  return getAccess(getAuth(), requestHeaders);
});

/**
 * The caller's role as stored, after giving a root admin (ADMIN_EMAILS) the admin role if their session is older than
 * the role. Seeing the app as someone else (support) is never an admin session. Never trusted from the client.
 */
const currentRole = cache(async (): Promise<string | null> => {
  const access = await currentAccess();
  if (!access || access.impersonatedBy) return null;
  const rootAdmins = readAdminEnv().ADMIN_EMAILS;
  if (access.role !== "admin" && rootAdmins.length > 0) {
    return ensureRootAdmin(getDb(), access.caller.userId, rootAdmins);
  }
  return access.role;
});

/** Whether the signed-in caller has every permission asked (packages/auth/src/access.ts). */
export async function callerCan(permissions: Permissions): Promise<boolean> {
  return roleCan(await currentRole(), permissions);
}

/**
 * The gate of every admin page and action. No session: to sign-in, back here after. A session without the permission:
 * 403 and the access-denied page (X5).
 */
export async function requirePermission(
  locale: string,
  permissions: Permissions,
  back = "/app/admin",
): Promise<AdminActor> {
  const access = await currentAccess();
  if (!access) return redirect({ href: { pathname: "/sign-in", query: { next: `/${locale}${back}` } }, locale });
  const role = await currentRole();
  if (!roleCan(role, permissions)) forbidden();
  return { userId: access.caller.userId, role };
}

/** Which admin sections the caller may open: each tab is shown only to those who may open it. */
export async function adminAreas() {
  const [users, invites, items, spend, metrics] = await Promise.all([
    callerCan({ user: ["list"] }),
    callerCan({ invite: ["manage"] }),
    callerCan({ itemBank: ["read"] }),
    callerCan({ aiSpend: ["read"] }),
    callerCan({ metrics: ["read"] }),
  ]);
  return { users, invites, items, spend, metrics };
}
