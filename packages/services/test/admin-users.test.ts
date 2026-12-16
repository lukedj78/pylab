import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { codeSubmissionRepository, type Db, itemAnswerRepository, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { getAdminUser, listUsers, NotAllowedError, startPath } from "../src/index.ts";
import { fake, seedFakeContent } from "./support.ts";

const admin = { userId: "admin-1", role: "admin" };
const author = { userId: "author-1", role: "author" };
const anna = { userId: "user-a" };
let db: Db;

beforeEach(async () => {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified, role, banned) values
    ('admin-1', 'Luca Rossi', 'luca@pylab.test', true, 'admin', false),
    ('author-1', 'Marco', 'marco@pylab.test', true, 'author', false),
    ('user-a', 'Anna', 'anna@pylab.test', true, null, true)`);
  await seedFakeContent(owner);
  await pg.exec("set role app_rls");
  db = owner as unknown as Db;
});

describe("the Users page (J4)", () => {
  it("is for admins only, searches and filters, and says where each person is", async () => {
    await startPath(anna, "P1_P2", { db });
    const { rows, total } = await listUsers(admin, {}, db, { curriculum: fake });
    expect(total).toBe(3);
    const firstModule = fake.modules.find((m) => m.band === "P1");
    expect(rows.find((r) => r.id === "user-a")?.place).toMatchObject({
      kind: "lesson",
      band: "P1",
      module: firstModule?.title,
      position: 1,
    });
    expect(rows.find((r) => r.id === "admin-1")?.place).toBeNull();

    expect((await listUsers(admin, { search: "marco" }, db)).total).toBe(1);
    expect((await listUsers(admin, { filter: "admin" }, db)).rows.map((r) => r.id)).toEqual(["admin-1"]);
    expect((await listUsers(admin, { filter: "author" }, db)).rows.map((r) => r.id)).toEqual(["author-1"]);
    expect((await listUsers(admin, { filter: "suspended" }, db)).rows.map((r) => r.id)).toEqual(["user-a"]);
    await expect(listUsers(author, {}, db)).rejects.toBeInstanceOf(NotAllowedError);
  });
});

describe("the user page (J5)", () => {
  it("is for admins only, and null for an unknown person", async () => {
    await expect(getAdminUser(author, "user-a", db)).rejects.toBeInstanceOf(NotAllowedError);
    await expect(getAdminUser({ userId: "x", role: null }, "user-a", db)).rejects.toBeInstanceOf(NotAllowedError);
    expect(await getAdminUser(admin, "nobody", db)).toBeNull();
    expect(await getAdminUser(admin, "", db)).toBeNull();
  });

  it("shows counts and places, never the learner's code, exam answers or tutor messages", async () => {
    await startPath(anna, "P1_P2", { db });
    const secret = "print('my very own solution 4242')";
    await codeSubmissionRepository.record(db, anna.userId, {
      itemId: "p1-ex-001",
      context: "practice",
      runner: "browser",
      code: secret,
      results: [{ name: "ok", passed: true }],
    });
    await codeSubmissionRepository.record(db, anna.userId, {
      itemId: "p1-exam-001",
      context: "exam",
      runner: "server",
      code: `${secret} # exam`,
      results: [{ name: "ok", passed: true }],
    });
    await itemAnswerRepository.record(db, anna.userId, {
      itemId: "p1-mc-9",
      context: "exam",
      choice: 3,
      correct: true,
    });

    const detail = await getAdminUser(admin, anna.userId, db, { curriculum: fake });
    expect(detail).toMatchObject({
      email: "anna@pylab.test",
      suspended: true,
      openSessions: 0,
      passkeys: { count: 0, names: [] },
      path: { place: { kind: "lesson", band: "P1", position: 1 }, solved: 1 },
    });
    expect(detail?.path.lastPracticeAt).toBeInstanceOf(Date);

    // The server's answer holds exactly these fields: nothing that carries code, answers or messages.
    expect(Object.keys(detail ?? {}).sort()).toEqual(
      [
        "avatar",
        "banExpires",
        "banned",
        "createdAt",
        "email",
        "id",
        "lastSeenAt",
        "name",
        "openSessions",
        "passkeys",
        "path",
        "role",
        "suspended",
        "username",
      ].sort(),
    );
    expect(Object.keys(detail?.path ?? {}).sort()).toEqual(["band", "lastPracticeAt", "place", "solved"]);
    const json = JSON.stringify(detail);
    expect(json).not.toContain("4242");
    expect(json).not.toContain("p1-exam-001");
    expect(json).not.toContain("p1-mc-9");
  });
});
