import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/client.ts";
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
});
