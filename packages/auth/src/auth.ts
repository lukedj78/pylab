import { passkey } from "@better-auth/passkey";
import type { Caller } from "@pylab/contracts";
import type { Db } from "@pylab/db";
import { type AdminAuditAction, adminAuditRepository, schema, signupRepository } from "@pylab/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { admin, emailOTP } from "better-auth/plugins";
import { and, eq, gt } from "drizzle-orm";
import { ac, DEFAULT_ROLE, isRootAdminEmail, roleCan, roles } from "./access.ts";
import { DISPLAY_NAME_MAX_LENGTH, isSafeDisplayName } from "./display-name.ts";
import { accessCodeEmail, localeOfRequest, type SendAuthEmail, welcomeEmail } from "./emails.ts";

export type CreateAuthOptions = {
  /** The application database (DATABASE_URL). The auth tables have no row-level security: see db/schema/auth.ts. */
  db: Db;
  secret: string;
  /**
   * The app's public URL; when undefined Better Auth infers it from the request. Its hostname is the passkeys'
   * relying party (rpID): a passkey made on localhost works on localhost only, one made on the real domain there only.
   */
  baseURL?: string | undefined;
  sendEmail: SendAuthEmail;
  /**
   * Better Auth's rate limiter, kept in the database (table rate_limit, migration 0021) so every Vercel instance shares
   * one count. Undefined: on in production only (Better Auth's default); tests turn it on to prove the limit holds.
   */
  rateLimit?: boolean | undefined;
  /**
   * The root admins: the addresses in ADMIN_EMAILS, read on each call. They get the admin role on sign-in (and on an
   * admin page visit, see ensureRootAdmin), and nobody can take it from them or ban them in the app: the way back in
   * if every other admin is gone. Everyone else's role lives in the database only. Default: none.
   */
  rootAdmins?: (() => readonly string[]) | undefined;
  /**
   * Whether anyone may open an account (SIGNUP_MODE=open). Default false: a new account needs an address in the list, a
   * root admin's address, or an invite used for it (signupRepository.claimInvite) before the code is asked for.
   */
  signupOpen?: (() => boolean) | undefined;
};

/** The error code of a sign-up that is not allowed: the screens show "PyLab is by invitation only". */
export const INVITE_ONLY = "INVITE_ONLY";

/** The email-code endpoints that can end in a new account (or send a code to a stranger): checked for a new address. */
const CODE_PATHS = new Set(["/email-otp/send-verification-otp", "/sign-in/email-otp", "/email-otp/verify-email"]);

/** How long a code works, in seconds. The email says so (@pylab/email-templates, Email.code.validity). */
export const CODE_TTL_SECONDS = 10 * 60;

/** How long seeing the app as someone else lasts before the session ends by itself: 30 minutes. */
export const IMPERSONATION_SECONDS = 30 * 60;

/** Roles the plugin treats as staff: they cannot be impersonated (no role has "impersonate-admins") or banned. */
const STAFF_ROLES = ["admin", "editor"];

/**
 * The admin plugin's endpoints PyLab does not use. No role has their permission, so the plugin answers 403; they
 * are turned away here first, as if they did not exist, should a role ever gain it by mistake. No passwords (set-user-
 * password would add one), no accounts made or rewritten by an admin (create, update), and deleting a person goes
 * through their own GDPR deletion, never an admin's button.
 */
const CLOSED_ADMIN_PATHS = new Set([
  "/admin/create-user",
  "/admin/update-user",
  "/admin/remove-user",
  "/admin/set-user-password",
]);

/**
 * What a session opened to see the app as someone else (support) may not do: change the person's name, email or
 * passkeys, close their other sessions, delete the account. Reading, practising and looking around stay possible.
 */
const NOT_WHILE_IMPERSONATING = new Set([
  "/update-user",
  "/delete-user",
  "/change-email",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/revoke-session",
  "/passkey/generate-register-options",
  "/passkey/verify-registration",
  "/passkey/delete-passkey",
  "/passkey/update-passkey",
]);

/** The target's state read before an admin action, carried on the request's context to the after hook. */
type BeforeState = { role: string; status: "active" | "suspended"; sessions: number };
const BEFORE = Symbol("pylab.adminBefore");
type WithBefore = { context: { [BEFORE]?: BeforeState } };
const setBefore = (ctx: unknown, state: BeforeState) => {
  (ctx as WithBefore).context[BEFORE] = state;
};
const beforeOf = (ctx: unknown): BeforeState | undefined => (ctx as WithBefore).context[BEFORE];

const forbidden = (code: string, message: string) => APIError.from("FORBIDDEN", { code, message });

const INVALID_NAME = {
  code: "INVALID_NAME",
  message: `A name holds letters, spaces, apostrophes, hyphens and dots, up to ${DISPLAY_NAME_MAX_LENGTH} characters, and no web address.`,
};

/**
 * Better Auth for PyLab, with no passwords (as in Luca's other apps). A passkey (Face ID, Touch ID, a security key)
 * is the main way in; a six-digit code by email is the other one, and the only one for a new account: the first code
 * creates the account (with the name typed on the sign-up page) and proves the address in the same step.
 *
 * Accounts made before this, with a password: the password no longer signs in, the code does. Their old credential row
 * stays in `account`, unused. An address that never confirmed its email (someone may have claimed it with a password
 * of their own) is handled by Better Auth on the first code sign-in: it drops the unproven sessions and credentials
 * before it lets the inbox owner in, so a stranger's earlier claim never opens the account.
 *
 * A code request answers the same for every address, known or new, so the page says nothing about who has an account.
 * Codes are stored hashed, work once, for ten minutes and three tries; the endpoints have Better Auth's strict rate limit.
 */
export function createAuth({
  db,
  secret,
  baseURL,
  sendEmail,
  rateLimit,
  rootAdmins = () => [],
  signupOpen = () => false,
}: CreateAuthOptions) {
  /** An address may open an account when sign-up is open, it is a root admin's, or it is in the list. */
  const mayJoin = async (email: unknown) => {
    if (signupOpen()) return true;
    if (typeof email !== "string" || !email.trim()) return false;
    if (isRootAdminEmail(email, rootAdmins())) return true;
    return signupRepository.isAllowed(db, email);
  };
  const findUserByEmail = async (email: unknown) => {
    if (typeof email !== "string" || !email.trim()) return undefined;
    const [row] = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, email.trim().toLowerCase()));
    return row;
  };
  const inviteOnly = () =>
    APIError.from("FORBIDDEN", {
      code: INVITE_ONLY,
      message: "PyLab is by invitation only. Ask for an invite, or use the one you were sent.",
    });

  const audit = (
    action: AdminAuditAction,
    actorUserId: string,
    targetUserId: string | null,
    detail?: Record<string, string | number | null>,
  ) => adminAuditRepository.record(db, { action, actorUserId, targetUserId, ...(detail ? { detail } : {}) });

  const findUser = async (id: unknown) => {
    if (typeof id !== "string" || !id) return undefined;
    const [row] = await db
      .select({
        id: schema.user.id,
        email: schema.user.email,
        role: schema.user.role,
        banned: schema.user.banned,
        banExpires: schema.user.banExpires,
      })
      .from(schema.user)
      .where(eq(schema.user.id, id));
    return row;
  };
  const isStaff = (row: { email: string; role: string | null }) =>
    isRootAdminEmail(row.email, rootAdmins()) ||
    (row.role ?? DEFAULT_ROLE).split(",").some((r) => STAFF_ROLES.includes(r.trim()));

  const beforeHook = createAuthMiddleware(async (ctx) => {
    const body = (ctx.body ?? {}) as { name?: unknown; userId?: unknown; role?: unknown };

    // The name typed at sign-up is printed in the greeting of the code email: a plain name only.
    if (ctx.path === "/sign-in/email-otp" || ctx.path === "/update-user") {
      if (body.name !== undefined && (typeof body.name !== "string" || !isSafeDisplayName(body.name))) {
        throw APIError.from("BAD_REQUEST", INVALID_NAME);
      }
    }

    if (CLOSED_ADMIN_PATHS.has(ctx.path)) throw APIError.fromStatus("NOT_FOUND");

    // Sign-up on invitation: someone who has an account is never asked; a new address needs to be admitted (a list entry
    // or an invite used for it). The page says so before a code is sent, instead of mailing one that cannot be used.
    if (CODE_PATHS.has(ctx.path)) {
      const email = (ctx.body as { email?: unknown } | undefined)?.email;
      if (!(await findUserByEmail(email)) && !(await mayJoin(email))) throw inviteOnly();
    }

    if (NOT_WHILE_IMPERSONATING.has(ctx.path)) {
      const session = await getSessionFromCtx(ctx);
      if (session?.session.impersonatedBy) {
        throw forbidden(
          "NOT_WHILE_IMPERSONATING",
          "Not while seeing the app as someone else. Go back to your account first.",
        );
      }
    }

    if (ctx.path === "/admin/set-role") {
      const session = await getSessionFromCtx(ctx);
      if (!session) return; // the plugin answers 401
      if (body.userId === session.user.id) {
        throw forbidden("CANNOT_CHANGE_OWN_ROLE", "You cannot change your own role: ask another admin.");
      }
      const target = await findUser(body.userId);
      if (target && isRootAdminEmail(target.email, rootAdmins()) && body.role !== "admin") {
        throw forbidden("ROOT_ADMIN", "This admin is set in ADMIN_EMAILS: change it there.");
      }
      // Staff are never suspended: a suspended person is reactivated before becoming an admin or an editor.
      const asked = (Array.isArray(body.role) ? body.role : [body.role]).map(String);
      const suspended = target?.banned && (!target.banExpires || target.banExpires > new Date());
      if (suspended && asked.some((r) => STAFF_ROLES.includes(r))) {
        throw forbidden(
          "SUSPENDED_STAFF",
          "A suspended account cannot become an admin or an editor: reactivate it first.",
        );
      }
    }

    if (ctx.path === "/admin/ban-user") {
      const session = await getSessionFromCtx(ctx);
      if (session && body.userId === session.user.id) {
        throw forbidden("CANNOT_BAN_YOURSELF", "You cannot suspend yourself: ask another admin.");
      }
      const target = await findUser(body.userId);
      if (target && isStaff(target))
        throw forbidden("CANNOT_BAN_STAFF", "An admin or an editor cannot be banned: change the role first.");
    }

    // What the person was before the change, for the record's "from" (written once the plugin has made the change).
    const audited = AUDITED_AFTER[ctx.path];
    if (audited) {
      const target = await findUser(body.userId);
      if (target) {
        const sessions =
          audited === "revoke-sessions"
            ? await db
                .select({ id: schema.session.id })
                .from(schema.session)
                .where(and(eq(schema.session.userId, target.id), gt(schema.session.expiresAt, new Date())))
            : [];
        setBefore(ctx, {
          role: target.role ?? DEFAULT_ROLE,
          status: target.banned && (!target.banExpires || target.banExpires > new Date()) ? "suspended" : "active",
          sessions: sessions.length,
        });
      }
    }

    // Impersonation is recorded before it starts: no record, no impersonation. The checks here are the plugin's own
    // (it repeats them), so a request turned away is not recorded as done.
    if (ctx.path === "/admin/impersonate-user") {
      const session = await getSessionFromCtx(ctx);
      if (!session || session.session.impersonatedBy) return; // 401, or already someone else: the plugin refuses
      if (!roleCan((session.user as { role?: string | null }).role, { user: ["impersonate"] })) return;
      const target = await findUser(body.userId);
      if (!target) return;
      if (isStaff(target)) throw forbidden("CANNOT_IMPERSONATE_STAFF", "An admin or an editor cannot be impersonated.");
      await audit("impersonate", session.user.id, target.id, { minutes: IMPERSONATION_SECONDS / 60 });
    }

    if (ctx.path === "/admin/stop-impersonating") {
      const session = await getSessionFromCtx(ctx);
      const by = session?.session.impersonatedBy;
      if (session && by) await audit("stop-impersonating", by, session.user.id);
    }
  });

  /** The admin actions that went through, recorded after the plugin did them. */
  const afterHook = createAuthMiddleware(async (ctx) => {
    const action = AUDITED_AFTER[ctx.path];
    if (!action) return;
    const returned = ctx.context.returned;
    if (!returned || returned instanceof APIError || returned instanceof Response) return;
    const session = await getSessionFromCtx(ctx);
    if (!session) return;
    const body = (ctx.body ?? {}) as { userId?: unknown; role?: unknown; banExpiresIn?: unknown };
    const targetUserId = typeof body.userId === "string" ? body.userId : null;
    const before = beforeOf(ctx);
    // Who (the actor), what (the action), and the person's state before and after it.
    const role = Array.isArray(body.role) ? body.role.join(",") : String(body.role);
    const detail: Record<string, string | number | null> =
      action === "set-role"
        ? { role, from: before?.role ?? null, to: role }
        : action === "ban"
          ? {
              from: before?.status ?? null,
              to: "suspended",
              expiresInSeconds: typeof body.banExpiresIn === "number" ? body.banExpiresIn : null,
            }
          : action === "unban"
            ? { from: before?.status ?? null, to: "active" }
            : { from: before?.sessions ?? null, to: 0 };
    await audit(action, session.user.id, targetUserId, detail);
  });

  const auth = betterAuth({
    appName: "PyLab",
    secret,
    baseURL,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        passkey: schema.passkey,
        rateLimit: schema.rateLimit,
      },
    }),
    // One count for all instances: in memory, each Vercel instance would count on its own and the code-by-email
    // endpoints (spam, Resend cost) would be barely limited. The special rules (sign-in, codes: 3 per 10 s) stay.
    rateLimit: { enabled: rateLimit, storage: "database", modelName: "rateLimit" },
    // The client's address on Vercel: x-vercel-forwarded-for is set by Vercel's edge and cannot be forged from outside;
    // x-forwarded-for is the fallback for `next start` behind another proxy.
    advanced: { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for"] } },
    emailAndPassword: { enabled: false },
    hooks: { before: beforeHook, after: afterHook },
    databaseHooks: {
      // Whatever the route, no account is made for an address that is not admitted.
      user: {
        create: {
          async before(newUser) {
            if (!(await mayJoin(newUser.email))) throw inviteOnly();
          },
          // The welcome goes once, when the account is made. A failed send never undoes the sign-up.
          async after(user, ctx) {
            try {
              const origin = new URL(ctx?.context.baseURL ?? baseURL ?? "").origin;
              await sendEmail(
                await welcomeEmail(
                  { email: user.email, name: user.name },
                  origin,
                  localeOfRequest(ctx?.request?.headers ?? ctx?.headers),
                ),
              );
            } catch (error) {
              console.error("[auth] welcome email not sent", error instanceof Error ? error.message : error);
            }
          },
        },
      },
      session: {
        create: {
          // A root admin signing in gets the admin role, if they do not have it yet (see rootAdmins).
          async after(session) {
            await ensureRootAdmin(db, session.userId, rootAdmins());
          },
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_TTL_SECONDS,
        allowedAttempts: 3,
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp }, ctx) {
          const known = await ctx?.context.internalAdapter.findUserByEmail(email);
          await sendEmail(
            await accessCodeEmail(
              { email, name: known?.user.name },
              otp,
              localeOfRequest(ctx?.request?.headers ?? ctx?.headers),
            ),
          );
        },
      }),
      passkey({ rpName: "PyLab" }),
      admin({
        ac,
        roles,
        defaultRole: DEFAULT_ROLE,
        adminRoles: STAFF_ROLES,
        impersonationSessionDuration: IMPERSONATION_SECONDS,
        bannedUserMessage:
          "This account is suspended. Write to the address on the privacy page if you think it is a mistake.",
      }),
    ],
  });
  return auth;
}

export type Auth = ReturnType<typeof createAuth>;

const AUDITED_AFTER: Record<string, AdminAuditAction | undefined> = {
  "/admin/set-role": "set-role",
  "/admin/ban-user": "ban",
  "/admin/unban-user": "unban",
  "/admin/revoke-user-sessions": "revoke-sessions",
};

/**
 * Gives a root admin (ADMIN_EMAILS) the admin role when they do not have it, and returns the role they end up with.
 * Called on every sign-in, and by the admin pages' gate so that a session opened before this role existed works too.
 */
export async function ensureRootAdmin(db: Db, userId: string, rootAdmins: readonly string[]): Promise<string | null> {
  const [row] = await db
    .select({ email: schema.user.email, role: schema.user.role })
    .from(schema.user)
    .where(eq(schema.user.id, userId));
  if (!row) return null;
  if (!isRootAdminEmail(row.email, rootAdmins) || row.role === "admin") return row.role;
  await db.update(schema.user).set({ role: "admin" }).where(eq(schema.user.id, userId));
  return "admin";
}

/** Who is calling, what their role is, and the admin behind the session when it is an impersonation (support). */
export type Access = {
  caller: Caller;
  /** As stored; null reads as user. */
  role: string | null;
  /** The admin's user id while an admin sees the app as this person; null otherwise. */
  impersonatedBy: string | null;
  /** When this session ends: for an impersonation, at most 30 minutes after it began. */
  expiresAt: Date;
};

/** The verified access for a request, or null when there is no valid session. One session read. */
export async function getAccess(auth: Auth, headers: Headers): Promise<Access | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  return {
    caller: { kind: "user", userId: session.user.id, email: session.user.email, name: session.user.name },
    role: session.user.role ?? null,
    impersonatedBy: session.session.impersonatedBy ?? null,
    expiresAt: new Date(session.session.expiresAt),
  };
}

/** The verified caller for a request, or null when there is no valid session. Never trust a cookie's presence alone. */
export async function getCaller(auth: Auth, headers: Headers): Promise<Caller | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  return { kind: "user", userId: session.user.id, email: session.user.email, name: session.user.name };
}
