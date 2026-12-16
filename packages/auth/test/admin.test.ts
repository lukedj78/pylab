import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { Db } from "@pylab/db";
import { accountRepository, adminAuditRepository, codeSubmissionRepository, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { roleCan } from "../src/access.ts";
import { type Auth, createAuth, getAccess, IMPERSONATION_SECONDS } from "../src/auth.ts";
import type { AuthEmail } from "../src/emails.ts";

const BASE = "http://localhost:3000";
const ROOT = "luca@pylab.test";

let auth: Auth;
let outbox: AuthEmail[];
let db: Db;
let pg: PGlite;

function cookieFrom(headers: Headers | null | undefined): Headers {
  const setCookie = headers?.get("set-cookie") ?? "";
  return new Headers({
    cookie: setCookie
      .split(/,(?=\s*[\w.-]+=)/)
      .map((c) => c.split(";")[0]?.trim() ?? "")
      .filter((c) => c && !/=$/.test(c))
      .join("; "),
  });
}

beforeEach(async () => {
  pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  // As the application role, so the grants of 0022 are what is tested.
  await pg.exec("set role app_rls");
  outbox = [];
  db = owner as unknown as Db;
  auth = createAuth({
    db,
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: BASE,
    sendEmail: async (email) => {
      outbox.push(email);
    },
    rootAdmins: () => [ROOT],
    signupOpen: () => true,
  });
});

async function signIn(email: string, name = "Someone") {
  await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" }, headers: new Headers() });
  const otp = outbox.at(-1)?.text.match(/^(\d{6})$/m)?.[1] ?? "";
  const res = await auth.api.signInEmailOTP({ body: { email, otp, name }, returnHeaders: true });
  return { userId: res.response.user.id, headers: cookieFrom(res.headers) };
}

async function roleOf(userId: string) {
  const { rows } = await pg.query<{ role: string | null }>(`select role from "user" where id = $1`, [userId]);
  return rows[0]?.role;
}

async function setRole(as: Headers, userId: string, role: "user" | "editor" | "admin") {
  return auth.api.setRole({ body: { userId, role }, headers: as });
}

describe("roles and permissions", () => {
  it("an admin does everything, an editor only reads the item bank, an author also writes it, a user nothing", () => {
    expect(roleCan("admin", { user: ["list", "ban", "impersonate"], aiSpend: ["read"], itemBank: ["read"] })).toBe(
      true,
    );
    expect(roleCan("editor", { itemBank: ["read"] })).toBe(true);
    expect(roleCan("editor", { itemBank: ["author"] })).toBe(false);
    expect(roleCan("author", { itemBank: ["read", "author"] })).toBe(true);
    expect(roleCan("author", { user: ["list"] })).toBe(false);
    expect(roleCan("editor", { aiSpend: ["read"] })).toBe(false);
    expect(roleCan("admin", { metrics: ["read"] })).toBe(true);
    for (const role of ["editor", "author", "user", null]) expect(roleCan(role, { metrics: ["read"] })).toBe(false);
    expect(roleCan("editor", { user: ["list"] })).toBe(false);
    expect(roleCan("user", { itemBank: ["read"] })).toBe(false);
    expect(roleCan(null, { itemBank: ["read"] })).toBe(false);
    expect(roleCan("superuser", { itemBank: ["read"] })).toBe(false);
    expect(roleCan("user,editor", { itemBank: ["read"] })).toBe(true);
    expect(roleCan("admin", {})).toBe(false);
  });

  it("only an admin publishes exam and placement items and manages the author keys (#8)", () => {
    expect(roleCan("admin", { itemBank: ["publish-exam"], authorKey: ["manage"] })).toBe(true);
    for (const role of ["editor", "author", "user", null]) {
      expect(roleCan(role, { itemBank: ["publish-exam"] })).toBe(false);
      expect(roleCan(role, { authorKey: ["manage"] })).toBe(false);
    }
  });

  it("a new account is a user; an address in ADMIN_EMAILS becomes admin when it signs in", async () => {
    const anna = await signIn("anna@pylab.test");
    expect(await roleOf(anna.userId)).toBe("user");
    const luca = await signIn(ROOT.toUpperCase());
    expect(await roleOf(luca.userId)).toBe("admin");
    const access = await getAccess(auth, luca.headers);
    expect(access).toMatchObject({ role: "admin", impersonatedBy: null, caller: { email: ROOT } });
  });

  it("only those allowed list people; the plugin's unused endpoints do not exist", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test");
    const list = await auth.api.listUsers({ query: { limit: 10 }, headers: luca.headers });
    expect(list.users.map((u) => u.email).sort()).toEqual(["anna@pylab.test", ROOT]);
    await expect(auth.api.listUsers({ query: {}, headers: anna.headers })).rejects.toMatchObject({ statusCode: 403 });
    await setRole(luca.headers, anna.userId, "editor");
    await expect(auth.api.listUsers({ query: {}, headers: anna.headers })).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      auth.api.setUserPassword({
        body: { userId: anna.userId, newPassword: "a-long-password-1" },
        headers: luca.headers,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      auth.api.createUser({ body: { email: "x@pylab.test", name: "X" }, headers: luca.headers }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(auth.api.removeUser({ body: { userId: anna.userId }, headers: luca.headers })).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(
      auth.api.adminUpdateUser({ body: { userId: anna.userId, data: { email: "z@x.test" } }, headers: luca.headers }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("changing a role", () => {
  it("records who gave which role to whom", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test", "Anna");
    await setRole(luca.headers, anna.userId, "editor");
    expect(await roleOf(anna.userId)).toBe("editor");
    const [entry] = await adminAuditRepository.recent(db);
    expect(entry).toMatchObject({
      action: "set-role",
      actor: { id: luca.userId },
      target: { id: anna.userId, name: "Anna" },
      detail: { role: "editor", from: "user", to: "editor" },
    });
    await setRole(luca.headers, anna.userId, "user");
    expect((await adminAuditRepository.recent(db))[0]?.detail).toMatchObject({ from: "editor", to: "user" });
  });

  it("is for admins only: an author or an editor cannot change anyone's role", async () => {
    const luca = await signIn(ROOT);
    const marco = await signIn("marco@pylab.test");
    const anna = await signIn("anna@pylab.test");
    await auth.api.setRole({ body: { userId: marco.userId, role: "author" as "admin" }, headers: luca.headers });
    await expect(setRole(marco.headers, anna.userId, "editor")).rejects.toMatchObject({ statusCode: 403 });
    await expect(auth.api.banUser({ body: { userId: anna.userId }, headers: marco.headers })).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(
      auth.api.revokeUserSessions({ body: { userId: anna.userId }, headers: marco.headers }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(await roleOf(anna.userId)).toBe("user");
    expect(await getAccess(auth, anna.headers)).not.toBeNull();
  });

  it("refuses an unknown role, a change to one's own role, and demoting a root admin", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test");
    await expect(
      auth.api.setRole({ body: { userId: anna.userId, role: "owner" as "admin" }, headers: luca.headers }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(setRole(luca.headers, luca.userId, "user")).rejects.toMatchObject({
      body: { code: "CANNOT_CHANGE_OWN_ROLE" },
    });
    await setRole(luca.headers, anna.userId, "admin");
    await expect(setRole(anna.headers, luca.userId, "user")).rejects.toMatchObject({ body: { code: "ROOT_ADMIN" } });
    expect(await roleOf(luca.userId)).toBe("admin");
    // A user who is not an admin cannot change roles at all, not even their own.
    const bea = await signIn("bea@pylab.test");
    await expect(setRole(bea.headers, bea.userId, "admin")).rejects.toMatchObject({ statusCode: 403 });
    expect((await adminAuditRepository.recent(db)).map((e) => e.action)).toEqual(["set-role"]);
  });
});

describe("bans", () => {
  it("ends the person's sessions and keeps them out until unbanned; staff cannot be banned", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test");
    await codeSubmissionRepository.record(db, anna.userId, {
      itemId: "p1-ex-001",
      context: "practice",
      runner: "browser",
      code: "print(1)",
      results: [{ name: "ok", passed: true }],
    });
    await auth.api.banUser({ body: { userId: anna.userId, banReason: "spam" }, headers: luca.headers });
    expect(await getAccess(auth, anna.headers)).toBeNull();
    await expect(signIn("anna@pylab.test")).rejects.toMatchObject({ body: { code: "BANNED_USER" } });

    // Her data stays: the account and what she did are there, only suspended.
    expect(await roleOf(anna.userId)).toBe("user");
    const kept = await accountRepository.exportForUser(db, anna.userId);
    expect(kept?.adminActions.map((a) => a.action)).toEqual(["ban"]);
    expect(kept?.data.code_submissions).toHaveLength(1);

    await auth.api.unbanUser({ body: { userId: anna.userId }, headers: luca.headers });
    await signIn("anna@pylab.test");
    const [unban, ban] = await adminAuditRepository.recent(db);
    expect(ban).toMatchObject({
      action: "ban",
      actor: { id: luca.userId },
      target: { id: anna.userId },
      detail: { from: "active", to: "suspended" },
    });
    expect(unban).toMatchObject({ action: "unban", detail: { from: "suspended", to: "active" } });

    const eve = await signIn("eve@pylab.test");
    await setRole(luca.headers, eve.userId, "editor");
    await expect(auth.api.banUser({ body: { userId: eve.userId }, headers: luca.headers })).rejects.toMatchObject({
      body: { code: "CANNOT_BAN_STAFF" },
    });
    await expect(auth.api.banUser({ body: { userId: luca.userId }, headers: luca.headers })).rejects.toMatchObject({
      statusCode: 403,
      body: { code: "CANNOT_BAN_YOURSELF" },
    });
  });

  it("an admin is suspended only after their role is changed, and never by themselves", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test");
    await setRole(luca.headers, anna.userId, "admin");
    // Anna, now an admin, can neither suspend herself nor change her own role.
    await expect(auth.api.banUser({ body: { userId: anna.userId }, headers: anna.headers })).rejects.toMatchObject({
      body: { code: "CANNOT_BAN_YOURSELF" },
    });
    await expect(setRole(anna.headers, anna.userId, "user")).rejects.toMatchObject({
      body: { code: "CANNOT_CHANGE_OWN_ROLE" },
    });
    // Luca cannot suspend her while she is an admin; once she is a user, he can.
    await expect(auth.api.banUser({ body: { userId: anna.userId }, headers: luca.headers })).rejects.toMatchObject({
      body: { code: "CANNOT_BAN_STAFF" },
    });
    await setRole(luca.headers, anna.userId, "user");
    await auth.api.banUser({ body: { userId: anna.userId }, headers: luca.headers });
    expect(await getAccess(auth, anna.headers)).toBeNull();
    // And a suspended person cannot become staff until reactivated.
    await expect(setRole(luca.headers, anna.userId, "admin")).rejects.toMatchObject({
      body: { code: "SUSPENDED_STAFF" },
    });
    expect(await roleOf(anna.userId)).toBe("user");
    expect((await adminAuditRepository.recent(db)).map((e) => e.action)).toEqual(["ban", "set-role", "set-role"]);
  });

  it("closes all of a person's sessions on request, recorded", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test");
    const second = await signIn("anna@pylab.test");
    await auth.api.revokeUserSessions({ body: { userId: anna.userId }, headers: luca.headers });
    expect(await getAccess(auth, anna.headers)).toBeNull();
    expect(await getAccess(auth, second.headers)).toBeNull();
    expect(await getAccess(auth, luca.headers)).not.toBeNull();
    expect((await adminAuditRepository.recent(db))[0]).toMatchObject({
      action: "revoke-sessions",
      actor: { id: luca.userId },
      target: { id: anna.userId },
      detail: { from: 2, to: 0 },
    });
  });
});

describe("seeing the app as someone (support)", () => {
  async function impersonate(as: Headers, userId: string) {
    const res = await auth.api.impersonateUser({ body: { userId }, headers: as, returnHeaders: true });

    // The browser keeps the admin's cookie aside (admin_session) and gets the new session cookie.
    const jar = new Map<string, string>();
    for (const part of [as.get("cookie") ?? "", cookieFrom(res.headers).get("cookie") ?? ""]) {
      for (const c of part.split("; ").filter(Boolean)) {
        const [k, ...v] = c.split("=");
        if (k) jar.set(k, v.join("="));
      }
    }
    return new Headers({ cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") });
  }

  it("lasts 30 minutes, is recorded before it starts and at its end, and cannot change the account", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test");
    const before = Date.now();
    const asAnna = await impersonate(luca.headers, anna.userId);

    const access = await getAccess(auth, asAnna);
    expect(access).toMatchObject({ caller: { userId: anna.userId }, impersonatedBy: luca.userId, role: "user" });
    const session = await auth.api.getSession({ headers: asAnna });
    const expires = new Date(session?.session.expiresAt ?? 0).getTime();
    expect(expires - before).toBeLessThanOrEqual(IMPERSONATION_SECONDS * 1000 + 5_000);
    expect(expires - before).toBeGreaterThan(IMPERSONATION_SECONDS * 1000 - 60_000);
    expect((await adminAuditRepository.recent(db))[0]).toMatchObject({
      action: "impersonate",
      actor: { id: luca.userId },
      target: { id: anna.userId },
      detail: { minutes: 30 },
    });

    // The admin sees the app as Anna, but cannot touch her account.
    await expect(auth.api.updateUser({ body: { name: "Hacked" }, headers: asAnna })).rejects.toMatchObject({
      body: { code: "NOT_WHILE_IMPERSONATING" },
    });
    await expect(auth.api.deleteUser({ body: {}, headers: asAnna })).rejects.toMatchObject({
      body: { code: "NOT_WHILE_IMPERSONATING" },
    });
    // And from inside it, no admin powers: the role is Anna's.
    await expect(auth.api.listUsers({ query: {}, headers: asAnna })).rejects.toMatchObject({ statusCode: 403 });

    await auth.api.stopImpersonating({ headers: asAnna });
    expect(await getAccess(auth, asAnna)).toBeNull();
    const [last] = await adminAuditRepository.recent(db);
    expect(last).toMatchObject({
      action: "stop-impersonating",
      actor: { id: luca.userId },
      target: { id: anna.userId },
    });

    // Anna's own data export says that an admin looked at her account.
    const exported = await accountRepository.exportForUser(db, anna.userId);
    expect(exported?.adminActions.map((a) => a.action)).toEqual(["impersonate", "stop-impersonating"]);
  });

  it("is for admins only, never on staff, and a refused attempt is not recorded", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test");
    const eve = await signIn("eve@pylab.test");
    await expect(
      auth.api.impersonateUser({ body: { userId: eve.userId }, headers: anna.headers }),
    ).rejects.toMatchObject({ statusCode: 403 });
    await setRole(luca.headers, eve.userId, "editor");
    await expect(
      auth.api.impersonateUser({ body: { userId: eve.userId }, headers: luca.headers }),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      auth.api.impersonateUser({ body: { userId: eve.userId }, headers: eve.headers }),
    ).rejects.toMatchObject({
      statusCode: 403,
    });
    expect((await adminAuditRepository.recent(db)).map((e) => e.action)).toEqual(["set-role"]);
  });
});

describe("the record and account deletion", () => {
  it("a deleted account leaves the record's lines without its id; the app role cannot rewrite the record", async () => {
    const luca = await signIn(ROOT);
    const anna = await signIn("anna@pylab.test");
    await setRole(luca.headers, anna.userId, "editor");
    expect(await accountRepository.deleteUser(db, anna.userId)).toBe(true);
    const [entry] = await adminAuditRepository.recent(db);
    expect(entry).toMatchObject({ action: "set-role", actor: { id: luca.userId }, target: null });
    await expect(pg.query(`update admin_audit set action = 'x'`)).rejects.toThrow(/permission denied/);
    await expect(pg.query(`delete from admin_audit`)).rejects.toThrow(/permission denied/);
  });
});
