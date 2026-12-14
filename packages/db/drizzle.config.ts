import { defineConfig } from "drizzle-kit";

// Migrations run as the database owner on a direct (unpooled) connection. `generate` needs no database.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "postgres://localhost:5432/pylab";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  dbCredentials: { url },
});
