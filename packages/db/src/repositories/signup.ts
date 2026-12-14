import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "../client.ts";
import { signupInvite, user } from "../schema/auth.ts";

/** Without 0/O/1/I/L so a code read aloud or typed from a screenshot is not misread. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_CODE_LENGTH = 10;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
/** Codes are shown in capitals; people paste them with spaces or in lower case. */
export const normalizeInviteCode = (code: string) => code.replace(/[\s-]/g, "").toUpperCase();

function newInviteCode(): string {
  const bytes = randomBytes(INVITE_CODE_LENGTH);
  let code = "";
  for (const byte of bytes) code += ALPHABET[byte % ALPHABET.length];
  return code;
}

export type InviteStatus = "active" | "used" | "expired" | "revoked";
export type InviteRow = {
  id: string;
  code: string;
  note: string | null;
  status: InviteStatus;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  usedByEmail: string | null;
};

export type ClaimResult = "claimed" | "invalid";

/** What the invite page (A4) may say about a link: its state and the first name of who sent it, nothing else. */
export type InviteLookup = { status: InviteStatus; inviterName: string | null };

const statusOf = (r: { revokedAt: Date | null; usedAt: Date | null; expiresAt: Date }, now: Date): InviteStatus =>
  r.revokedAt ? "revoked" : r.usedAt ? "used" : r.expiresAt <= now ? "expired" : "active";

/**
 * Who may open a new account (migration 0001): an address an invite was used for. Not user-owned: read by Better Auth's hooks before anyone is signed in
 * and written by the admin page, outside `withUser`.
 */
export const signupRepository = {
  /** Whether an invite was used for this address: it may open an account. */
  isAllowed: async (db: Db, email: string): Promise<boolean> => {
    const [row] = await db
      .select({ id: signupInvite.id })
      .from(signupInvite)
      .where(and(eq(signupInvite.usedByEmail, normalizeEmail(email)), isNotNull(signupInvite.usedAt)))
      .limit(1);
    return !!row;
  },

  /** Whether this address already has an account: it signs in, no invite needed. */
  hasAccount: async (db: Db, email: string): Promise<boolean> => {
    const [row] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, normalizeEmail(email)))
      .limit(1);
    return !!row;
  },

  createInvite: async (db: Db, input: { createdBy: string | null; note?: string | undefined; expiresAt: Date }) => {
    const [row] = await db
      .insert(signupInvite)
      .values({
        code: newInviteCode(),
        note: input.note?.trim() || null,
        createdBy: input.createdBy,
        expiresAt: input.expiresAt,
      })
      .returning({ id: signupInvite.id, code: signupInvite.code });
    return row as { id: string; code: string };
  },

  invites: async (db: Db, now = new Date()): Promise<InviteRow[]> => {
    const rows = await db.select().from(signupInvite).orderBy(desc(signupInvite.createdAt)).limit(100);
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      note: r.note,
      status: statusOf(r, now),
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      usedAt: r.usedAt,
      usedByEmail: r.usedByEmail,
    }));
  },

  /**
   * The invite behind a link, for the page that opens it (A4): its state and the name of the admin who made it. Null
   * for a code that does not exist. Codes are ten characters from a 31-letter alphabet, so a lookup reveals nothing
   * that can be guessed.
   */
  findInvite: async (db: Db, code: string, now = new Date()): Promise<InviteLookup | null> => {
    const normalized = normalizeInviteCode(code);
    if (normalized.length !== INVITE_CODE_LENGTH) return null;
    const [row] = await db
      .select({
        revokedAt: signupInvite.revokedAt,
        usedAt: signupInvite.usedAt,
        expiresAt: signupInvite.expiresAt,
        inviterName: user.name,
      })
      .from(signupInvite)
      .leftJoin(user, eq(user.id, signupInvite.createdBy))
      .where(eq(signupInvite.code, normalized))
      .limit(1);
    if (!row) return null;
    const first = row.inviterName?.trim().split(/\s+/)[0];
    return { status: statusOf(row, now), inviterName: first || null };
  },

  /** Stops an unused invite from working; false when it is not there, was used, or is already revoked. */
  revokeInvite: async (db: Db, id: string, now = new Date()): Promise<boolean> => {
    const rows = await db
      .update(signupInvite)
      .set({ revokedAt: now })
      .where(and(eq(signupInvite.id, id), isNull(signupInvite.usedAt), isNull(signupInvite.revokedAt)))
      .returning({ id: signupInvite.id });
    return rows.length > 0;
  },

  /**
   * Uses an invite for an address: marks it used (once, atomically); from then on the address may open an account. "invalid" for a
   * wrong, used, revoked or expired code, all alike, so nothing says which codes exist.
   */
  claimInvite: async (db: Db, code: string, email: string, now = new Date()): Promise<ClaimResult> => {
    const normalized = normalizeEmail(email);
    const [row] = await db
      .update(signupInvite)
      .set({ usedAt: now, usedByEmail: normalized })
      .where(
        and(
          eq(signupInvite.code, normalizeInviteCode(code)),
          isNull(signupInvite.usedAt),
          isNull(signupInvite.revokedAt),
          gt(signupInvite.expiresAt, now),
        ),
      )
      .returning({ id: signupInvite.id });
    return row ? "claimed" : "invalid";
  },
};
