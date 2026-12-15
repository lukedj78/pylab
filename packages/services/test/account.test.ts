import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { codeSubmissionRepository, type Db, profileRepository, schema, USER_DATA_TABLES } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import {
  answerPlacement,
  DELETE_CONFIRMATION,
  deleteMyAccount,
  exportMyData,
  getPlacementView,
  isDeleteConfirmation,
  listMyPasskeys,
  startPlacement,
} from "../src/index.ts";
import { fake, seedFakeContent } from "./support.ts";

const anna = { userId: "user-a", email: "Anna@A.test" };
const bruno = { userId: "user-b" };

const submission = {
  itemId: "p1-ex-001",
  context: "practice" as const,
  runner: "browser" as const,
  code: "def add(a, b):\n    return a + b\n",
  results: [{ name: "adds", passed: true }],
};

async function database(): Promise<{ db: Db; pg: PGlite }> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values
    ('user-a', 'Anna', 'anna@a.test', true), ('user-b', 'Bruno', 'bruno@b.test', true)`);
  await pg.exec(`insert into passkey (id, name, public_key, user_id, credential_id, counter, device_type, backed_up)
    values ('pk-a', 'iPhone', 'secret-key', 'user-a', 'cred-a', 0, 'multiDevice', true)`);
  await seedFakeContent(owner);
  await pg.exec("set role app_rls");
  return { db: owner as unknown as Db, pg };
}

describe("the person's GDPR rights", () => {
  it("export their data, including their profile, without the passkey's key", async () => {
    const { db } = await database();
    await profileRepository.upsert(db, anna.userId, { preferredSessionMinutes: 20, overallBand: "P2" });
    const out = await exportMyData(anna, db);
    expect(out?.account.email).toBe("anna@a.test");
    expect(out?.data.user_profiles[0]).toMatchObject({ overall_band: "P2", preferred_session_minutes: 20 });
    expect(out?.passkeys).toEqual([expect.objectContaining({ name: "iPhone" })]);
    expect(out?.placementEstimates).toEqual([]);
    expect(JSON.stringify(out)).not.toContain("secret-key");
  });

  it("the export reads back the estimate of each finished placement test", async () => {
    const { db, pg } = await database();
    const { attemptId } = await startPlacement(anna, { db });
    const view = await getPlacementView(anna, { db });
    if (view.kind !== "item") throw new Error("no item");
    const item = fake.getPlacementItem(view.item.id);
    if (!item || !("answer" in item)) throw new Error("the first item is a choice");
    const log = { error: () => {}, warn: () => {} };
    await answerPlacement(anna, { attemptId, itemId: item.id, kind: "choice", choice: item.answer }, { db, log });
    // An open test has no estimate yet; once finished (here: given up after one answer) it has one.
    expect((await exportMyData(anna, db))?.placementEstimates).toEqual([]);
    await pg.exec("reset role");
    await pg.query("update placement_attempts set finished_at = now() where id = $1", [attemptId]);
    await pg.exec("set role app_rls");
    const [estimate] = (await exportMyData(anna, db))?.placementEstimates ?? [];
    expect(estimate).toMatchObject({ attemptId, overall: { band: expect.stringMatching(/^P[1-5]$/) } });
    expect(estimate?.finishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(estimate?.skills.concepts).toMatchObject({ answered: 1 });
  });

  it("the confirmation word is ELIMINA or DELETE, in any case, nothing else", () => {
    expect(DELETE_CONFIRMATION).toEqual({ en: "DELETE", it: "ELIMINA" });
    expect(isDeleteConfirmation("ELIMINA")).toBe(true);
    expect(isDeleteConfirmation("  elimina ")).toBe(true);
    expect(isDeleteConfirmation("DELETE")).toBe(true);
    expect(isDeleteConfirmation("ELIMIN")).toBe(false);
    expect(isDeleteConfirmation("anna@a.test")).toBe(false);
    expect(isDeleteConfirmation("")).toBe(false);
  });

  it("delete the account only with the word typed: profile, progress, code, passkeys and codes go, Bruno stays", async () => {
    const { db, pg } = await database();
    for (const who of [anna, bruno]) {
      await profileRepository.upsert(db, who.userId, { overallBand: "P2" });
      await codeSubmissionRepository.record(db, who.userId, submission);
      await startPlacement(who, { db });
    }
    await pg.exec("reset role");
    await pg.exec(`insert into lesson_progress (user_id, lesson_id, step, solution_shown, hints)
      values ('user-a', 'p1-m1-l1', 2, '[]'::jsonb, '{}'::jsonb), ('user-b', 'p1-m1-l1', 2, '[]'::jsonb, '{}'::jsonb)`);
    await pg.exec(`insert into account (id, account_id, provider_id, user_id, created_at, updated_at)
      values ('acc-a', 'anna@a.test', 'credential', 'user-a', now(), now())`);
    await pg.exec(`insert into verification (id, identifier, value, expires_at)
      values ('v-a', 'sign-in-otp-anna@a.test', 'hashed', now() + interval '10 minutes'),
             ('v-b', 'sign-in-otp-bruno@b.test', 'hashed', now() + interval '10 minutes')`);
    await pg.exec(`insert into signup_invite (code, note, expires_at, used_at, used_by_email)
      values ('INVITEANNA', 'e2e', now() + interval '7 days', now(), 'anna@a.test')`);
    await pg.exec("set role app_rls");

    // Anna's export holds her rows and nobody else's.
    const out = await exportMyData(anna, db);
    expect(out?.data.code_submissions).toHaveLength(1);
    expect(out?.data.lesson_progress).toHaveLength(1);
    expect(out?.data.placement_attempts).toHaveLength(1);
    expect(JSON.stringify(out)).not.toContain("user-b");

    expect(await listMyPasskeys(anna, db)).toHaveLength(1);
    expect(await deleteMyAccount(anna, "anna@a.test", db)).toBe("confirmation_mismatch");
    expect(await deleteMyAccount(anna, "", db)).toBe("confirmation_mismatch");
    expect(await exportMyData(anna, db)).not.toBeNull();
    expect(await deleteMyAccount(anna, "ELIMINA", db)).toBe("deleted");
    expect(await exportMyData(anna, db)).toBeNull();
    expect(await listMyPasskeys(anna, db)).toEqual([]);

    await pg.exec("reset role");
    for (const table of [...USER_DATA_TABLES, "passkey", "session", "account"]) {
      const { rows } = await pg.query(`select 1 from "${table}" where user_id = $1`, [anna.userId]);
      expect(rows, table).toEqual([]);
    }
    const left = async (sql: string) => (await pg.query(sql)).rows.length;
    expect(await left(`select 1 from verification where identifier like '%anna@a.test'`)).toBe(0);
    expect(await left(`select 1 from verification where identifier like '%bruno@b.test'`)).toBe(1);
    expect(await left(`select 1 from signup_invite where used_by_email = 'anna@a.test'`)).toBe(0);
    expect(await left(`select 1 from signup_invite where code = 'INVITEANNA' and used_at is not null`)).toBe(1);
    for (const table of ["user_profiles", "code_submissions", "lesson_progress", "placement_attempts"]) {
      expect(await left(`select 1 from "${table}" where user_id = 'user-b'`), table).toBe(1);
    }
    await pg.exec("set role app_rls");
    expect(await deleteMyAccount(anna, "DELETE", db)).toBe("not_found");
  });
});
