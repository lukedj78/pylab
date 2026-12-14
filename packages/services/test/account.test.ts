import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type Db, profileRepository, schema } from "@pylab/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { deleteMyAccount, exportMyData, listMyPasskeys } from "../src/index.ts";

const anna = { userId: "user-a", email: "Anna@A.test" };

async function database(): Promise<Db> {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values ('user-a', 'Anna', 'anna@a.test', true)`);
  await pg.exec("set role app_rls");
  return owner as unknown as Db;
}

describe("the person's GDPR rights", () => {
  it("export their data, including their profile", async () => {
    const db = await database();
    await profileRepository.upsert(db, anna.userId, { preferredSessionMinutes: 20, overallBand: "P2" });
    const out = await exportMyData(anna, db);
    expect(out?.account.email).toBe("anna@a.test");
    expect(out?.data.user_profiles[0]).toMatchObject({ overall_band: "P2", preferred_session_minutes: 20 });
  });

  it("delete the account only with their own email typed, then nothing is left to export", async () => {
    const db = await database();
    expect(await deleteMyAccount(anna, "someone@else.test", db)).toBe("confirmation_mismatch");
    expect(await deleteMyAccount(anna, "", db)).toBe("confirmation_mismatch");
    expect(await deleteMyAccount(anna, "  anna@a.TEST ", db)).toBe("deleted");
    expect(await exportMyData(anna, db)).toBeNull();
    expect(await deleteMyAccount(anna, "anna@a.test", db)).toBe("not_found");
  });

  it("list their own passkeys", async () => {
    const db = await database();
    expect(await listMyPasskeys(anna, db)).toEqual([]);
  });
});
