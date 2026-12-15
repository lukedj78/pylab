import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, describe, expect, it } from "vitest";
import { main } from "../src/status.ts";

/** `db:status` end to end against a Postgres on the wire (PGlite behind its socket server), as it runs before a deploy. */
const servers: { stop: () => Promise<void> }[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) await server.stop();
});

/** A port the system has just found free: a fixed or random one can be taken on a shared runner. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

async function serve(migrated: boolean): Promise<string> {
  const db = new PGlite();
  if (migrated) {
    await migrate(drizzle({ client: db }), {
      migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)),
    });
  }
  const port = await freePort();
  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port });
  await server.start();
  servers.push({ stop: () => server.stop().then(() => db.close()) });
  return `postgres://postgres@127.0.0.1:${port}/postgres`;
}

function capture() {
  const lines: string[] = [];
  return {
    lines,
    log: { log: (line: string) => lines.push(line), error: (...a: unknown[]) => lines.push(a.join(" ")) },
  };
}

describe("db:status", () => {
  it("passes on a migrated database whose application role keeps row-level security", async () => {
    const url = await serve(true);
    const { lines, log } = capture();
    expect(await main({ DATABASE_URL_UNPOOLED: url, DATABASE_URL: url }, log)).toBe(0);
    expect(lines[0]).toMatch(/migrations: \d+ applied, 0 pending/);
    expect(lines.some((l) => /withUser runs as app_rls .* ok$/.test(l))).toBe(true);
    expect(lines).toContain("DATABASE_URL content keys: ok, can switch to content_reader");
  });

  it("fails on an empty database: migrations pending and no app_rls to switch to", async () => {
    const url = await serve(false);
    const { lines, log } = capture();
    expect(await main({ DATABASE_URL_UNPOOLED: url, DATABASE_URL: url }, log)).toBe(1);
    expect(lines.some((l) => l.includes("pending  0000_roles"))).toBe(true);
    expect(lines.some((l) => l.includes("cannot switch to app_rls"))).toBe(true);
  });

  it("skips what is not set, and answers 2 when nothing is set or nothing answers", async () => {
    const url = await serve(true);
    const { lines, log } = capture();
    expect(await main({ DATABASE_URL: url }, log)).toBe(0);
    expect(lines[0]).toBe("migrations: skipped (DATABASE_URL_UNPOOLED not set)");
    expect(await main({ DATABASE_URL_UNPOOLED: url }, log)).toBe(0);
    expect(lines.at(-1)).toBe("DATABASE_URL: skipped (not set)");
    expect(await main({}, log)).toBe(2);
    expect(await main({ DATABASE_URL_UNPOOLED: "postgres://nobody@127.0.0.1:1/none" }, log)).toBe(2);
  });
});
