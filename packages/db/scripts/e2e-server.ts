// A throwaway Postgres for the end-to-end tests (apps/web/e2e): PGlite in memory with every migration applied, served
// on the Postgres wire protocol so the app connects with its usual driver and DATABASE_URL. Nothing is written to disk;
// stopping the process drops the data.
//   node scripts/e2e-server.ts   (port from E2E_DB_PORT, default 54329; E2E_CONTENT_SEED: a module whose default
//   export seeds the database with content, on the owner role)
// Production runs every query on user data as app_rls (withUser, SET LOCAL ROLE). PGlite has one session for every
// connection, so it switches that session to app_rls once the migrations are in, as production does per transaction.
import { fileURLToPath, pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/schema/index.ts";

const port = Number(process.env.E2E_DB_PORT ?? 54329);

const db = new PGlite();
await migrate(drizzle({ client: db }), {
  migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)),
});
// The content tables are written by the owner: the fake curriculum the tests solve is seeded before the role switch.
const contentSeed = process.env.E2E_CONTENT_SEED;
if (contentSeed) {
  const { default: seed } = await import(pathToFileURL(contentSeed).href);
  await seed(drizzle({ client: db, schema }));
}
await db.exec("set role app_rls");

// The socket server queues every protocol message on the one session and keeps a connection's turn only inside a
// transaction. A driver's extended query is several messages (Parse, Bind, Describe, Execute, then Sync): if another
// connection's message lands between them, the unnamed statement or portal is someone else's ("unnamed prepared
// statement does not exist") and the replies cross. So the session also counts as busy from a connection's first
// extended-query message to its Sync, and the queue serves that connection alone until then.
let extendedQueryOpen = false;
const EXTENDED = new Set(["P", "B", "D", "E", "C", "H"].map((c) => c.charCodeAt(0)));
const SYNC = "S".charCodeAt(0);
const SIMPLE_QUERY = "Q".charCodeAt(0);
const isInTransaction = db.isInTransaction.bind(db);
db.isInTransaction = () => extendedQueryOpen || isInTransaction();
const execProtocolRawStream = db.execProtocolRawStream.bind(db);
db.execProtocolRawStream = (message, options) => {
  const type = message[0];
  if (type !== undefined && EXTENDED.has(type)) extendedQueryOpen = true;
  else if (type === SYNC || type === SIMPLE_QUERY) extendedQueryOpen = false;
  return execProtocolRawStream(message, options);
};
// A connection that drops mid-query: the server rolls the session back, and nothing is waiting on a Sync any more.
const exec = db.exec.bind(db);
db.exec = (query, options) => {
  if (query.trim().toUpperCase() === "ROLLBACK") extendedQueryOpen = false;
  return exec(query, options);
};

const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port, maxConnections: 50 });
await server.start();
console.log(`e2e database ready on postgres://postgres@127.0.0.1:${port}/postgres`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  });
}
