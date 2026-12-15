import { type Permissions, roleCan } from "@pylab/auth/access";
import {
  type AdminUserRow,
  adminAuditRepository,
  adminUsersRepository,
  type Db,
  getDb,
  type InviteLookup,
  type InviteRow,
  normalizeEmail,
  signupRepository,
} from "@pylab/db";

/**
 * The invite-only beta (PRD §Beta, US-3): an admin makes a one-time link, valid for 14 days; whoever opens it types
 * their email, the invite is used for that address, and the usual six-digit code creates the account. Every account
 * made this way has the beta access at once (accessOf, mode "beta"): nothing to grant here.
 */

/** How long an invite works, in days (tasks.md, US-3). The admin page says so under the link. */
export const INVITE_DAYS = 14;

/** Who acts on the admin pages: the signed-in person and their role, both read from the verified session. */
export type AdminActor = { userId: string; role: string | null };

export class NotAllowedError extends Error {
  constructor() {
    super("Not allowed");
    this.name = "NotAllowedError";
  }
}

export class InvalidEmailError extends Error {
  constructor() {
    super("Invalid email");
    this.name = "InvalidEmailError";
  }
}

export function assertCan(actor: AdminActor, permissions: Permissions) {
  if (!roleCan(actor.role, permissions)) throw new NotAllowedError();
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A plausible email address, or null: the check the forms make before anything is stored or sent. */
export function cleanEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = normalizeEmail(value);
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

/**
 * Makes a one-time invite that works for 14 days. The email is required: an invite is always sent to an address, so
 * none is made without a valid one (shown in the list, never to the person who opens the link).
 */
export async function createInvite(
  actor: AdminActor,
  input: { email: string },
  db: Db = getDb(),
  now = new Date(),
): Promise<{ id: string; code: string; expiresAt: Date }> {
  assertCan(actor, { invite: ["manage"] });
  const email = cleanEmail(input.email);
  if (!email) throw new InvalidEmailError();
  const expiresAt = new Date(now.getTime() + INVITE_DAYS * 24 * 60 * 60 * 1000);
  const invite = await signupRepository.createInvite(db, {
    createdBy: actor.userId,
    note: email,
    expiresAt,
  });
  await adminAuditRepository.record(db, {
    action: "invite-create",
    actorUserId: actor.userId,
    targetUserId: null,
    detail: { inviteId: invite.id, days: INVITE_DAYS },
  });
  return { ...invite, expiresAt };
}

/** The latest invites, newest first, with their state (active, used, expired, revoked). */
export async function listInvites(actor: AdminActor, db: Db = getDb()): Promise<InviteRow[]> {
  assertCan(actor, { invite: ["manage"] });
  return signupRepository.invites(db);
}

/** Stops an invite nobody used yet; false when there was nothing to stop. */
export async function revokeInvite(actor: AdminActor, id: string, db: Db = getDb()): Promise<boolean> {
  assertCan(actor, { invite: ["manage"] });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const revoked = await signupRepository.revokeInvite(db, id);
  if (revoked) {
    await adminAuditRepository.record(db, {
      action: "invite-revoke",
      actorUserId: actor.userId,
      targetUserId: null,
      detail: { inviteId: id },
    });
  }
  return revoked;
}

/** What the invite page (A4) shows for a link: its state and who sent it. Anyone may ask; null for an unknown code. */
export function lookupInvite(code: string, db: Db = getDb()): Promise<InviteLookup | null> {
  if (typeof code !== "string" || code.length > 64) return Promise.resolve(null);
  return signupRepository.findInvite(db, code);
}

export type AcceptInviteResult = "ok" | "invalid" | "email";

/**
 * The invite page's step before a code is asked for: the invite is used for this address, which may then open an
 * account (packages/auth checks that, not the code). An address that already may sign in (an account, or an invite
 * used earlier) passes without spending the invite, so someone who mistyped the code and comes back is not shut out.
 * A wrong, used, revoked or expired invite is "invalid", all alike.
 */
export async function acceptInvite(code: string, email: string, db: Db = getDb()): Promise<AcceptInviteResult> {
  const address = cleanEmail(email);
  if (!address) return "email";
  if (typeof code !== "string" || code.length > 64) return "invalid";
  if ((await signupRepository.hasAccount(db, address)) || (await signupRepository.isAllowed(db, address))) return "ok";
  return (await signupRepository.claimInvite(db, code, address)) === "claimed" ? "ok" : "invalid";
}

/** The people with an account for the admin Users page (I1), newest first; `search` matches email or name. */
export type { AdminUserRow, InviteLookup, InviteRow, InviteStatus } from "@pylab/db";

export async function listUsers(
  actor: AdminActor,
  { search = "" }: { search?: string } = {},
  db: Db = getDb(),
): Promise<{ rows: AdminUserRow[]; total: number }> {
  assertCan(actor, { user: ["list"] });
  return adminUsersRepository.list(db, { search, limit: 200 });
}
