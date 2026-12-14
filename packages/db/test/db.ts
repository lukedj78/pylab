import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "../src/client.ts";
import * as schema from "../src/schema/index.ts";

export const USER_A = "user-a";
export const USER_B = "user-b";

/**
 * A fresh in-process Postgres with every migration applied and two users, then switched to the application role.
 * PGlite runs as a superuser, which ignores RLS: without `set role app_rls` the isolation tests would prove nothing.
 */
export async function testDatabase() {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)) });
  await pg.exec(`
    insert into "user" (id, name, email, email_verified) values
      ('${USER_A}', 'Anna', 'anna@a.test', true), ('${USER_B}', 'Bruno', 'bruno@b.test', true);
  `);
  await pg.exec("set role app_rls");
  return { pg, db: owner as unknown as Db };
}
