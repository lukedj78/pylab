import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Better Auth core tables (user, session, account, verification), with Better Auth's column shape: text ids that
// Better Auth generates, camelCase fields mapped to snake_case columns, every instant timezone-aware. Issue #4 wires
// Better Auth onto them; they live here so every user-owned table can reference user.id. No row-level security:
// Better Auth's adapter reads them outside any user context, so isolation on these tables is in the application.

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    /** The display name (1 to 40 characters): the greeting in the app and in the emails, and the initials of the avatar. */
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    // Better Auth's admin plugin (packages/auth, migration 0001). role: user, editor or admin (packages/auth/src/access.ts);
    // null reads as user. A banned person cannot sign in until ban_expires (null: for good).
    role: text("role"),
    banned: boolean("banned").default(false),
    banReason: text("ban_reason"),
    banExpires: timestamp("ban_expires", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    // The profile (migration 0016, boards K1 to K3). username: 3 to 20 letters, digits or underscores, unique whatever the
    // letter case (user_username_lower_idx); null for an account made before the profile existed, until the person
    // picks one. avatar: one of AVATARS (@pylab/contracts), null reads as the initials. profile_completed_at: when the
    // person finished or skipped "Your profile" (K1), so the step is shown once; accounts older than the step have it set.
    username: text("username"),
    avatar: text("avatar"),
    profileCompletedAt: timestamp("profile_completed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("user_username_lower_idx").on(sql`lower(${t.username})`)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    /** The admin who opened this session to see the app as its user (admin plugin, support); null for a normal one. */
    impersonatedBy: text("impersonated_by"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_userId_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index("account_userId_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// Better Auth's passkey plugin (@better-auth/passkey): one row per WebAuthn credential a person registered (Face ID,
// Touch ID, a security key). Sign-in has no password: a passkey, or a six-digit code by email (packages/auth).
export const passkey = pgTable(
  "passkey",
  {
    id: text("id").primaryKey(),
    name: text("name"),
    publicKey: text("public_key").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    credentialID: text("credential_id").notNull(),
    counter: integer("counter").notNull(),
    deviceType: text("device_type").notNull(),
    backedUp: boolean("backed_up").notNull(),
    transports: text("transports"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    aaguid: text("aaguid"),
  },
  (t) => [index("passkey_userId_idx").on(t.userId), index("passkey_credentialID_idx").on(t.credentialID)],
);

// Better Auth's rate limiter on the database (rateLimit.storage "database", packages/auth): one row per client IP and
// auth path, shared by every Vercel instance, so the code-by-email endpoints keep their limit however many instances
// run. No personal data beyond the key (IP and path); no row-level security, like the other Better Auth tables.
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// What the admins did (packages/auth, migration 0001): role changes, bans, closed sessions, the start and end of an
// impersonation. One row per action that went through; the application role may only add and read rows (0001 revokes
// UPDATE and DELETE), so a request cannot rewrite the record. An account deleted later leaves its rows with a null id.
// No row-level security: written by Better Auth's hooks and read by the admin page, outside any user context.
export const adminAudit = pgTable(
  "admin_audit",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    /** set-role, ban, unban, revoke-sessions, impersonate, stop-impersonating. */
    action: text("action").notNull(),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    targetUserId: text("target_user_id").references(() => user.id, { onDelete: "set null" }),
    /** The role set, the ban's length; never a session token. */
    detail: jsonb("detail").$type<Record<string, string | number | null>>(),
  },
  (t) => [index("admin_audit_at_idx").on(t.at)],
);

// Sign-up on invitation (packages/auth, migration 0001): only an address in ADMIN_EMAILS or one that has used an invite
// may open a new account; people who already have one are never asked. No row-level security: read before anyone is
// signed in, written by the admin page (permission invite:manage), like admin_audit.
//
// One-time invites: a random code (in a link /sign-up?invite=CODE), with an expiry. Used once (used_at, used_by_email:
// the address it let in, lower-cased) or revoked (revoked_at) it stops working; an unused, unrevoked, unexpired one is
// active.
export const signupInvite = pgTable(
  "signup_invite",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    code: text("code").notNull().unique(),
    /** Who it is for: a reminder for the admin, never shown to the invitee. */
    note: text("note"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    usedByEmail: text("used_by_email"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [index("signup_invite_created_idx").on(t.createdAt), index("signup_invite_used_by_idx").on(t.usedByEmail)],
);
