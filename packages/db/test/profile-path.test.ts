import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { profileRepository } from "../src/index.ts";
import * as schema from "../src/schema/index.ts";
import { testDatabase, USER_A, USER_B } from "./db.ts";

const migrations = fileURLToPath(new URL("../migrations", import.meta.url));

describe("the learning path on the profile", () => {
  it("accepts the P5 path, the last one, and still refuses any other value", async () => {
    const { db, pg } = await testDatabase();
    expect((await profileRepository.upsert(db, USER_A, { currentPath: "P5_TOP" })).currentPath).toBe("P5_TOP");
    // Straight on the table, as the owner: row-level security is not what is under test here.
    await pg.exec("reset role");
    await expect(
      pg.exec(`update user_profiles set current_path = 'P6_P7' where user_id = '${USER_A}'`),
    ).rejects.toThrow(/user_profiles_current_path_check/);
  });

  it("is an additive migration: rows written before it stay as they are, and the old values still hold", async () => {
    // The migrations up to the one before the P5 path, then a profile on P4→P5, then the P5 migration on top.
    const before = mkdtempSync(join(tmpdir(), "pylab-migrations-"));
    cpSync(migrations, before, { recursive: true });
    const journalPath = join(before, "meta", "_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: { tag: string }[] };
    const p5 = journal.entries.findIndex((entry) => entry.tag === "0008_p5_top_path");
    expect(p5).toBeGreaterThan(0);
    writeFileSync(journalPath, JSON.stringify({ ...journal, entries: journal.entries.slice(0, p5) }));

    const pg = new PGlite();
    const owner = drizzle({ client: pg, schema });
    await migrate(owner, { migrationsFolder: before });
    await pg.exec(`insert into "user" (id, name, email, email_verified) values
      ('${USER_A}', 'Anna', 'anna@a.test', true), ('${USER_B}', 'Bruno', 'bruno@b.test', true)`);
    await pg.exec(`insert into user_profiles (user_id, current_path, earned_band) values ('${USER_A}', 'P4_P5', 'P4')`);
    await expect(
      pg.exec(`insert into user_profiles (user_id, current_path) values ('${USER_B}', 'P5_TOP')`),
    ).rejects.toThrow(/user_profiles_current_path_check/);

    await migrate(owner, { migrationsFolder: migrations });
    const { rows } = await pg.query<{ user_id: string; current_path: string; earned_band: string }>(
      "select user_id, current_path, earned_band from user_profiles",
    );
    expect(rows).toEqual([{ user_id: USER_A, current_path: "P4_P5", earned_band: "P4" }]);
    await pg.exec(`insert into user_profiles (user_id, current_path) values ('${USER_B}', 'P5_TOP')`);
  });
});
