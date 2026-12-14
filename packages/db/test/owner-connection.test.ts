import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import type { Db } from "../src/client.ts";
import { profileRepository, withUser } from "../src/index.ts";
import * as schema from "../src/schema/index.ts";
import { USER_A, USER_B } from "./db.ts";

/**
 * Production as the Neon integration on Vercel sets it up: DATABASE_URL logs in as the owner, a non-superuser with
 * CREATEROLE and BYPASSRLS that also ran the migrations. The session itself is the owner (SET SESSION AUTHORIZATION),
 * so SET ROLE is checked against its real memberships, not PGlite's superuser.
 */
async function ownerDatabase() {
  const pg = new PGlite();
  await pg.exec(`
    create role neondb_owner login nosuperuser createrole bypassrls;
    alter database postgres owner to neondb_owner;
    set session authorization neondb_owner;
  `);
  const db = drizzle({ client: pg, schema });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)) });
  await pg.exec(`
    insert into "user" (id, name, email, email_verified) values
      ('${USER_A}', 'Anna', 'anna@a.test', true), ('${USER_B}', 'Bruno', 'bruno@b.test', true);
  `);
  return { pg, db: db as unknown as Db };
}

describe("row-level security on an owner connection", () => {
  it("the connection is the owner, which bypasses row-level security on its own", async () => {
    const { pg } = await ownerDatabase();
    const { rows } = await pg.query<{ user: string; bypass: boolean }>(
      "select current_user as user, rolbypassrls as bypass from pg_roles where rolname = current_user",
    );
    expect(rows[0]).toEqual({ user: "neondb_owner", bypass: true });
  });

  it("withUser runs as app_rls, so one user never reads another's rows", async () => {
    const { pg, db } = await ownerDatabase();
    await profileRepository.upsert(db, USER_A, { overallBand: "P1" });
    await profileRepository.upsert(db, USER_B, { overallBand: "P3" });
    expect((await profileRepository.get(db, USER_A))?.overallBand).toBe("P1");

    const seen = await withUser(db, USER_B, async (tx) => {
      const role = await tx.execute<{ user: string }>(sql`select current_user as user`);
      const rows = await tx.execute<{ user_id: string }>(sql`select user_id from user_profiles`);
      return { role: role.rows[0]?.user, owners: rows.rows.map((r) => r.user_id) };
    });
    expect(seen).toEqual({ role: "app_rls", owners: [USER_B] });

    // Both rows exist: only the owner, outside withUser, sees them all. The role does not outlive the transaction.
    const all = await pg.query<{ user: string; n: number }>(
      "select current_user as user, (select count(*)::int from user_profiles) as n",
    );
    expect(all.rows[0]).toEqual({ user: "neondb_owner", n: 2 });
  });

  it("withUser cannot write a row for another user", async () => {
    const { db } = await ownerDatabase();
    await expect(
      withUser(db, USER_A, (tx) =>
        tx.execute(sql`insert into user_profiles (user_id, overall_band) values (${USER_B}, 'P5')`),
      ),
    ).rejects.toThrow();
  });

  it("without the grant of 0001 the owner cannot switch, and withUser fails instead of bypassing", async () => {
    const { pg, db } = await ownerDatabase();
    await pg.exec("revoke app_rls from neondb_owner");
    await expect(profileRepository.get(db, USER_A)).rejects.toThrow();
  });
});
