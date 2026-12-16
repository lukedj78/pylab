import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/client.ts";
import { codeSubmissionRepository, itemAnswerRepository, practiceHistoryRepository } from "../src/index.ts";
import { adminUsersRepository } from "../src/repositories/admin-users.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

let db: Db;
let pg: Awaited<ReturnType<typeof testDatabase>>["pg"];
beforeEach(async () => {
  ({ db, pg } = await testDatabase());
});

describe("admin users", () => {
  it("lists everyone with their role, suspension and the last time a session was used", async () => {
    await pg.exec(`
      update "user" set role = 'admin' where id = '${USER_A}';
      update "user" set banned = true where id = '${USER_B}';
      insert into "session" (id, expires_at, token, user_id, updated_at) values
        ('s1', now() + interval '1 day', 't1', '${USER_A}', '2026-12-01T10:00:00Z'),
        ('s2', now() + interval '1 day', 't2', '${USER_A}', '2026-12-10T10:00:00Z');
    `);
    const { rows, total } = await adminUsersRepository.list(db);
    expect(total).toBe(2);
    const anna = rows.find((r) => r.id === USER_A);
    const bruno = rows.find((r) => r.id === USER_B);
    expect(anna).toMatchObject({ email: "anna@a.test", role: "admin", banned: false });
    expect(anna?.lastSeenAt?.toISOString()).toBe("2026-12-10T10:00:00.000Z");
    expect(bruno).toMatchObject({ role: null, banned: true, lastSeenAt: null });
  });

  it("searches the email or the name, without case, and reads % as a letter", async () => {
    expect((await adminUsersRepository.list(db, { search: "BRUNO" })).rows.map((r) => r.id)).toEqual([USER_B]);
    expect((await adminUsersRepository.list(db, { search: "a.test" })).total).toBe(1);
    expect((await adminUsersRepository.list(db, { search: "%" })).total).toBe(0);
  });

  it("counts the people who used a session in a period, each once", async () => {
    await pg.exec(`
      insert into "session" (id, expires_at, token, user_id, updated_at) values
        ('s1', now() + interval '1 day', 't1', '${USER_A}', '2026-12-01T10:00:00Z'),
        ('s2', now() + interval '1 day', 't2', '${USER_A}', '2026-12-10T10:00:00Z'),
        ('s3', now() + interval '1 day', 't3', '${USER_B}', '2026-11-30T23:00:00Z');
    `);
    const period = { from: new Date("2026-12-01T00:00:00Z"), to: new Date("2027-01-01T00:00:00Z") };
    expect(await adminUsersRepository.activeCount(db, period)).toBe(1);
    expect(await adminUsersRepository.activeCount(db, { ...period, from: new Date("2026-11-01T00:00:00Z") })).toBe(2);
    expect(await adminUsersRepository.activeCount(db, { ...period, from: new Date("2027-01-01T00:00:00Z") })).toBe(0);
  });

  it("filters the admins, the authors and the suspended (a ban that ran out is not one)", async () => {
    await pg.exec(`
      update "user" set role = 'author,admin' where id = '${USER_A}';
      update "user" set banned = true, ban_expires = '2026-12-01T00:00:00Z' where id = '${USER_B}';
    `);
    const ids = async (filter: "all" | "admin" | "author" | "suspended", now = new Date("2026-11-30T00:00:00Z")) =>
      (await adminUsersRepository.list(db, { filter, now })).rows.map((r) => r.id).sort();
    expect(await ids("all")).toEqual([USER_A, USER_B]);
    expect(await ids("admin")).toEqual([USER_A]);
    expect(await ids("author")).toEqual([USER_A]);
    expect(await ids("suspended")).toEqual([USER_B]);
    expect(await ids("suspended", new Date("2026-12-02T00:00:00Z"))).toEqual([]);
    expect((await adminUsersRepository.list(db, { filter: "admin", search: "bruno" })).total).toBe(0);
  });

  it("reads one person, their passkeys by name and the sessions still open", async () => {
    await pg.exec(`
      insert into "session" (id, expires_at, token, user_id, updated_at) values
        ('s1', now() + interval '1 day', 't1', '${USER_A}', now()),
        ('s2', now() - interval '1 day', 't2', '${USER_A}', now() - interval '2 days');
      insert into "passkey" (id, name, public_key, user_id, credential_id, counter, device_type, backed_up) values
        ('k1', 'iPhone', 'pk', '${USER_A}', 'c1', 0, 'multiDevice', true),
        ('k2', null, 'pk', '${USER_A}', 'c2', 0, 'singleDevice', false);
    `);
    expect(await adminUsersRepository.get(db, USER_A)).toMatchObject({ id: USER_A, email: "anna@a.test" });
    expect(await adminUsersRepository.get(db, "nobody")).toBeNull();
    expect(await adminUsersRepository.access(db, USER_A)).toEqual({
      passkeys: { count: 2, names: ["iPhone"] },
      openSessions: 1,
    });
    expect(await adminUsersRepository.access(db, USER_B)).toEqual({
      passkeys: { count: 0, names: [] },
      openSessions: 0,
    });
  });
});

describe("the practice summary for the admin (J5)", () => {
  it("counts the practice items solved once each and the last practice, not exam or placement work", async () => {
    expect(await practiceHistoryRepository.summary(db, USER_A)).toEqual({ solved: 0, lastAt: null });
    const run = {
      itemId: "p1-ex-001",
      context: "practice" as const,
      runner: "browser" as const,
      code: "print(1)",
      results: [{ name: "ok", passed: true }],
    };
    await codeSubmissionRepository.record(db, USER_A, run);
    await codeSubmissionRepository.record(db, USER_A, run);
    await codeSubmissionRepository.record(db, USER_A, {
      ...run,
      itemId: "p1-ex-002",
      results: [{ name: "ok", passed: false }],
    });
    await codeSubmissionRepository.record(db, USER_A, { ...run, itemId: "p1-ex-003", context: "exam" });
    await itemAnswerRepository.record(db, USER_A, {
      itemId: "p1-mc-001",
      context: "practice",
      choice: 1,
      correct: true,
    });
    await itemAnswerRepository.record(db, USER_A, {
      itemId: "p1-mc-002",
      context: "practice",
      choice: 0,
      correct: false,
    });
    const summary = await practiceHistoryRepository.summary(db, USER_A);
    expect(summary.solved).toBe(2);
    expect(summary.lastAt).toBeInstanceOf(Date);
    expect(await practiceHistoryRepository.summary(db, USER_B)).toEqual({ solved: 0, lastAt: null });
  });
});
