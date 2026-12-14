// Applies migrations/ as the database owner: `pnpm --filter @pylab/db db:migrate`.
// Needs DATABASE_URL_UNPOOLED (direct connection; Neon's pooler does not suit DDL) or DATABASE_URL.
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { verifiedSsl } from "./ssl.ts";

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL_UNPOOLED (or DATABASE_URL) is not set");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: verifiedSsl(url), max: 1 });
try {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)),
  });
  console.log("migrations applied");
} finally {
  await pool.end();
}
