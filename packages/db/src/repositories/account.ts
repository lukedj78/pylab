import { eq, inArray, sql } from "drizzle-orm";
import { type Db, withUser } from "../client.ts";
import { adminAudit, passkey, session, signupInvite, user, verification } from "../schema/auth.ts";

/**
 * Every table that holds one person's data, by its `user_id` column (row-level security on each). Kept in step with
 * the migrations by test/account.test.ts, which fails when a table with a user_id is missing here.
 */
export const USER_DATA_TABLES = [
  "user_profiles",
  "code_submissions",
  "lesson_progress",
  "item_answers",
  "learner_milestones",
  "track_progress",
  "review_cards",
  "review_logs",
  "placement_attempts",
  "placement_responses",
  "exam_attempts",
  "exam_responses",
  "exam_rubric_runs",
  "ai_project_calls",
  "daily_usage",
  "subscriptions",
  "billing_events",
] as const;

export type AccountExport = {
  exportedAt: string;
  account: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    createdAt: string;
    /** The profile (K1 to K3): the display name is `name`; null until the person picks a username or an avatar. */
    username: string | null;
    avatar: string | null;
    profileCompletedAt: string | null;
    /** user, editor or admin (null reads as user). */
    role: string | null;
    banned: boolean;
  };
  /** Sign-in devices: names and dates only, never the public keys. */
  passkeys: { name: string | null; deviceType: string; createdAt: string | null }[];
  /** Open sessions: when and from which browser, never the token. */
  sessions: { createdAt: string; expiresAt: string; userAgent: string | null }[];
  /** What an admin did to this account (role, ban, closed sessions, seeing the app as them for support), with when. */
  adminActions: { action: string; at: string }[];
  /** Every row of every table in USER_DATA_TABLES that belongs to the person, as stored. */
  data: Record<(typeof USER_DATA_TABLES)[number], Record<string, unknown>[]>;
};

const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null);

/** One of the person's passkeys as the account page lists it: never the public key or the credential id. */
export type PasskeySummary = { id: string; name: string | null; createdAt: Date | null };

export const accountRepository = {
  /** The person's passkeys, oldest first (board F1). The auth tables have no row-level security: scoped by user id. */
  passkeysOf: async (db: Db, userId: string): Promise<PasskeySummary[]> => {
    if (!userId) throw new Error("passkeysOf: userId is required");
    return db
      .select({ id: passkey.id, name: passkey.name, createdAt: passkey.createdAt })
      .from(passkey)
      .where(eq(passkey.userId, userId))
      .orderBy(passkey.createdAt, passkey.id);
  },

  /**
   * GDPR art. 15 and 20: everything PyLab stores about one person, read inside their own context (row-level
   * security on), in one JSON document. Secrets stay out: session tokens, passkey keys, old password hashes.
   */
  exportForUser: async (db: Db, userId: string, now: Date = new Date()): Promise<AccountExport | null> => {
    const [person] = await db.select().from(user).where(eq(user.id, userId));
    if (!person) return null;
    const keys = await db
      .select({ name: passkey.name, deviceType: passkey.deviceType, createdAt: passkey.createdAt })
      .from(passkey)
      .where(eq(passkey.userId, userId));
    const sessions = await db
      .select({ createdAt: session.createdAt, expiresAt: session.expiresAt, userAgent: session.userAgent })
      .from(session)
      .where(eq(session.userId, userId));
    const actions = await db
      .select({ action: adminAudit.action, at: adminAudit.at })
      .from(adminAudit)
      .where(eq(adminAudit.targetUserId, userId))
      .orderBy(adminAudit.at);
    const data = await withUser(db, userId, async (tx) => {
      const out = {} as AccountExport["data"];
      for (const table of USER_DATA_TABLES) {
        // Table names come from the constant above, never from input.
        const result = await tx.execute(sql`select * from ${sql.identifier(table)} where user_id = ${userId}`);
        out[table] = result.rows as Record<string, unknown>[];
      }
      return out;
    });
    return {
      exportedAt: now.toISOString(),
      account: {
        id: person.id,
        name: person.name,
        email: person.email,
        emailVerified: person.emailVerified,
        createdAt: person.createdAt.toISOString(),
        username: person.username,
        avatar: person.avatar,
        profileCompletedAt: iso(person.profileCompletedAt),
        role: person.role,
        banned: person.banned ?? false,
      },
      passkeys: keys.map((k) => ({ name: k.name, deviceType: k.deviceType, createdAt: iso(k.createdAt) })),
      sessions: sessions.map((s) => ({
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        userAgent: s.userAgent,
      })),
      adminActions: actions.map((a) => ({ action: a.action, at: a.at.toISOString() })),
      data,
    };
  },

  /**
   * GDPR art. 17: deletes the person. Every table with their data references "user" with ON DELETE CASCADE, so one
   * delete removes the sessions, passkeys, sign-in accounts and all of USER_DATA_TABLES in the same statement. The
   * address is also taken out of what is not tied to the user id: the sign-in codes waiting for it (Better Auth's
   * `verification`, "<type>-otp-<email>") and the invite it used (used_by_email; the invite stays used, so it does not
   * open a new account). What stays: the AI spend ledger (no user id, no content) and the admin record, whose ids to the
   * person become null. One transaction. Returns false when there was no such user.
   */
  deleteUser: async (db: Db, userId: string): Promise<boolean> => {
    if (!userId) throw new Error("deleteUser: userId is required");
    return db.transaction(async (tx) => {
      const removed = await tx.delete(user).where(eq(user.id, userId)).returning({ email: user.email });
      const email = removed[0]?.email;
      if (!email) return false;
      const address = email.trim().toLowerCase();
      const addresses = [...new Set([email, address])];
      const codes = ["sign-in", "email-verification", "forget-password", "change-email"].flatMap((type) =>
        addresses.map((value) => `${type}-otp-${value}`),
      );
      await tx.delete(verification).where(inArray(verification.identifier, [...codes, ...addresses]));
      await tx.update(signupInvite).set({ usedByEmail: null }).where(inArray(signupInvite.usedByEmail, addresses));
      return true;
    });
  },
};
