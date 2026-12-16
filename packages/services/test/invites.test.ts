import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { adminAuditRepository, type Db, schema, signupRepository } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import {
  acceptInvite,
  cleanEmail,
  createInvite,
  INVITE_DAYS,
  InvalidEmailError,
  listInvites,
  listUsers,
  lookupInvite,
  NotAllowedError,
  revokeInvite,
} from "../src/index.ts";

const admin = { userId: "admin-1", role: "admin" };
const author = { userId: "author-1", role: "author" };
let db: Db;

beforeEach(async () => {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified, role) values
    ('admin-1', 'Luca Rossi', 'luca@pylab.test', true, 'admin'),
    ('author-1', 'Marco', 'marco@pylab.test', true, 'author')`);
  await pg.exec("set role app_rls");
  db = owner as unknown as Db;
});

describe("invites", () => {
  it("are made by admins only, for 14 days, and recorded", async () => {
    const now = new Date("2026-12-14T10:00:00Z");
    const invite = await createInvite(admin, { email: " Giulia@Esempio.it " }, db, now);
    expect(invite.expiresAt.toISOString()).toBe("2026-12-28T10:00:00.000Z");
    expect(INVITE_DAYS).toBe(14);
    const [row] = await listInvites(admin, db);
    expect(row).toMatchObject({ note: "giulia@esempio.it", status: "active" });
    const [entry] = await adminAuditRepository.recent(db, 1);
    expect(entry).toMatchObject({ action: "invite-create", detail: { days: 14 } });
    await expect(createInvite(admin, { email: "" }, db)).rejects.toBeInstanceOf(InvalidEmailError);
    await expect(createInvite(admin, { email: "nope" }, db)).rejects.toBeInstanceOf(InvalidEmailError);
    await expect(createInvite(author, { email: "a@esempio.it" }, db)).rejects.toBeInstanceOf(NotAllowedError);
    await expect(listInvites({ userId: "x", role: null }, db)).rejects.toBeInstanceOf(NotAllowedError);
  });

  it("work once: the first address claims it, a second one is refused", async () => {
    const { code } = await createInvite(admin, { email: "giulia@esempio.it" }, db);
    expect(await lookupInvite(code, db)).toEqual({ status: "active", inviterName: "Luca" });
    expect(await acceptInvite(code, "Giulia@Esempio.it", db)).toBe("ok");
    expect(await signupRepository.isAllowed(db, "giulia@esempio.it")).toBe(true);
    expect(await lookupInvite(code, db)).toMatchObject({ status: "used" });
    expect(await acceptInvite(code, "paolo@esempio.it", db)).toBe("invalid");
    // The same person coming back (a mistyped code) is let through without a second invite.
    expect(await acceptInvite(code, "giulia@esempio.it", db)).toBe("ok");
  });

  it("let someone who already has an account through, and refuse a bad email or an expired or revoked link", async () => {
    expect(await acceptInvite("WHATEVER22", "marco@pylab.test", db)).toBe("ok");
    expect(await acceptInvite("WHATEVER22", "not-an-email", db)).toBe("email");
    const revoked = await createInvite(admin, { email: "a@esempio.it" }, db);
    expect(await revokeInvite(admin, revoked.id, db)).toBe(true);
    const [audit] = await adminAuditRepository.recent(db, 1);
    expect(audit).toMatchObject({
      action: "invite-revoke",
      actor: { id: admin.userId },
      detail: { inviteId: revoked.id },
    });
    expect((await listInvites(admin, db)).find((i) => i.id === revoked.id)?.status).toBe("revoked");
    await expect(revokeInvite(author, revoked.id, db)).rejects.toBeInstanceOf(NotAllowedError);
    expect(await acceptInvite(revoked.code, "a@esempio.it", db)).toBe("invalid");
    const expired = await createInvite(
      admin,
      { email: "b@esempio.it" },
      db,
      new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
    );
    expect(await lookupInvite(expired.code, db)).toMatchObject({ status: "expired" });
    expect(await acceptInvite(expired.code, "b@esempio.it", db)).toBe("invalid");
    expect(await lookupInvite("x".repeat(100), db)).toBeNull();
    expect(await revokeInvite(admin, "not-a-uuid", db)).toBe(false);
  });

  it("checks an email", () => {
    expect(cleanEmail(" A@B.it ")).toBe("a@b.it");
    expect(cleanEmail("a@b")).toBeNull();
    expect(cleanEmail(42)).toBeNull();
  });

  it("accepts plus-addressed emails", () => {
    expect(cleanEmail("Luca+Tag@Gmail.com")).toBe("luca+tag@gmail.com");
    expect(cleanEmail("learner+user@example.com")).toBe("learner+user@example.com");
  });
});

describe("admin users", () => {
  it("are listed for admins only", async () => {
    const { rows, total } = await listUsers(admin, {}, db);
    expect(total).toBe(2);
    expect(rows.map((r) => r.email).sort()).toEqual(["luca@pylab.test", "marco@pylab.test"]);
    expect((await listUsers(admin, { search: "marco" }, db)).total).toBe(1);
    await expect(listUsers(author, {}, db)).rejects.toBeInstanceOf(NotAllowedError);
  });
});
