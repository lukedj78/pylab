import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/client.ts";
import { accountRepository, codeSubmissionRepository, profileRepository, USER_DATA_TABLES } from "../src/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

let db: Db;
let pg: PGlite;

beforeEach(async () => {
  ({ db, pg } = await testDatabase());
});

const submission = {
  itemId: "p1-ex-001",
  context: "practice" as const,
  runner: "browser" as const,
  code: "def add(a, b):\n    return a + b\n",
  results: [{ name: "adds", passed: true }],
};

/** Better Auth's own tables: exported by hand (without secrets) and removed by the cascade, not listed as data. */
const AUTH_TABLES = ["account", "passkey", "session"];

describe("accountRepository", () => {
  it("lists every table that holds a person's data", async () => {
    const { rows } = await pg.query<{ table_name: string }>(
      `select distinct table_name from information_schema.columns
       where table_schema = 'public' and column_name = 'user_id' order by table_name`,
    );
    const withUserId = rows.map((r) => r.table_name).filter((t) => !AUTH_TABLES.includes(t));
    expect([...USER_DATA_TABLES].sort()).toEqual(withUserId);
  });

  it("every table with a user_id goes away with the person (a chain of ON DELETE CASCADE from user)", async () => {
    const { rows } = await pg.query<{ child: string; parent: string; rule: string }>(
      `select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent, c.confdeltype::text as rule
       from pg_constraint c where c.contype = 'f'`,
    );
    const strip = (name: string) => name.replaceAll('"', "");
    const reached = new Set(["user"]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const fk of rows) {
        if (fk.rule === "c" && reached.has(strip(fk.parent)) && !reached.has(strip(fk.child))) {
          reached.add(strip(fk.child));
          grew = true;
        }
      }
    }
    for (const table of [...USER_DATA_TABLES, ...AUTH_TABLES]) expect(reached, table).toContain(table);
    // Nothing refers to a person in a way that would block the delete. The admin record (0022), the admin settings and
    // the author keys (who made and revoked one) keep their lines with
    // the person's id set to null.
    expect(rows.filter((fk) => strip(fk.parent) === "user" && fk.rule !== "c" && fk.rule !== "n")).toEqual([]);
    expect(
      rows
        .filter((fk) => fk.rule === "n")
        .map((fk) => strip(fk.child))
        .sort(),
    ).toEqual([
      "admin_audit",
      "admin_audit",
      "app_settings",
      "author_keys",
      "author_keys",
      "content_check_runs",
      "signup_invite",
    ]);
  });

  it("exports the person's own data and nobody else's", async () => {
    await profileRepository.upsert(db, USER_A, { overallBand: "P1" });
    await profileRepository.upsert(db, USER_B, { overallBand: "P3" });
    await codeSubmissionRepository.record(db, USER_A, submission);

    const out = await accountRepository.exportForUser(db, USER_A, new Date("2026-12-12T00:00:00Z"));
    expect(out?.exportedAt).toBe("2026-12-12T00:00:00.000Z");
    expect(out?.account).toMatchObject({ id: USER_A, email: "anna@a.test", name: "Anna" });
    expect(Object.keys(out?.data ?? {}).sort()).toEqual([...USER_DATA_TABLES].sort());
    expect(out?.data.user_profiles).toHaveLength(1);
    expect(out?.data.user_profiles[0]).toMatchObject({ user_id: USER_A });
    expect(out?.data.code_submissions).toHaveLength(1);
    expect(out?.data.code_submissions[0]).toMatchObject({ code: submission.code, passed: true });
    expect(JSON.stringify(out)).not.toContain(USER_B);
    expect(await accountRepository.exportForUser(db, "nobody")).toBeNull();
  });

  it("deletes the person and everything of theirs as the application role, and leaves the others alone", async () => {
    await profileRepository.upsert(db, USER_A, { overallBand: "P1" });
    await profileRepository.upsert(db, USER_B, { overallBand: "P3" });
    await codeSubmissionRepository.record(db, USER_A, submission);

    expect(await accountRepository.deleteUser(db, USER_A)).toBe(true);
    expect(await accountRepository.deleteUser(db, USER_A)).toBe(false);

    await pg.exec("reset role");
    for (const table of USER_DATA_TABLES) {
      const { rows } = await pg.query(`select 1 from "${table}" where user_id = $1`, [USER_A]);
      expect(rows, table).toEqual([]);
    }
    const { rows: people } = await pg.query<{ id: string }>(`select id from "user" order by id`);
    expect(people.map((p) => p.id)).toEqual([USER_B]);
    const { rows: theirs } = await pg.query(`select 1 from user_profiles where user_id = $1`, [USER_B]);
    expect(theirs).toHaveLength(1);
  });

  it("lists the person's own passkeys, oldest first, without their keys", async () => {
    const add = (id: string, userId: string, name: string | null, at: string) =>
      pg.query(
        `insert into passkey (id, name, public_key, user_id, credential_id, counter, device_type, backed_up, created_at)
         values ($1, $2, 'secret-key', $3, $4, 0, 'multiDevice', true, $5)`,
        [id, name, userId, `cred-${id}`, at],
      );
    await add("pk-2", USER_A, "iPhone", "2026-12-02T00:00:00Z");
    await add("pk-1", USER_A, null, "2026-12-01T00:00:00Z");
    await add("pk-b", USER_B, "Mac", "2026-12-01T00:00:00Z");

    const keys = await accountRepository.passkeysOf(db, USER_A);
    expect(keys.map((k) => [k.id, k.name])).toEqual([
      ["pk-1", null],
      ["pk-2", "iPhone"],
    ]);
    expect(JSON.stringify(keys)).not.toContain("secret-key");
    expect(await accountRepository.passkeysOf(db, "nobody")).toEqual([]);
    await expect(accountRepository.passkeysOf(db, "")).rejects.toThrow();
  });
});
