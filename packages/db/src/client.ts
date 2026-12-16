import { readServerEnv } from "@pylab/config";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index.ts";
import { verifiedSsl } from "./ssl.ts";

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * One pool per process, on the standard Postgres driver (portable off Neon). DATABASE_URL may log in as a login role
 * of app_rls (app_user) or as the owner, as the Neon integration on Vercel sets it: withUser switches to app_rls either
 * way, so row-level security applies. Migrations use DATABASE_URL_UNPOOLED. Without a url, DATABASE_URL is read from
 * the server env.
 */
export function createDb(url: string = readServerEnv().DATABASE_URL): Db & { $client: pg.Pool } {
  return drizzle({ client: new pg.Pool({ connectionString: verifiedSsl(url), max: 5 }), schema });
}

const g = globalThis as unknown as { __pylabDb?: Db };

/** Lazy, HMR-safe singleton: the env is read and the pool opened on first use, never on import (next build). */
export function getDb(): Db {
  g.__pylabDb ??= createDb();
  return g.__pylabDb;
}

/**
 * Every query on user-owned data goes through here. It opens a transaction, switches to the application role with
 * SET LOCAL ROLE app_rls (NOSUPERUSER NOBYPASSRLS, so row-level security applies even on an owner connection) and
 * sets the user with set_config(..., true). Both are local to this transaction, so a pooled connection (Neon's pooler
 * included) never carries one request's role or user into the next. migration 0001 lets the owner switch to app_rls.
 */
export async function withUser<T>(database: Db, userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!userId) throw new Error("withUser: userId is required");
  return database.transaction(async (tx) => {
    await tx.execute(sql`set local role app_rls`);
    await tx.execute(sql`select set_config('app.user', ${userId}, true)`);
    return fn(tx);
  });
}

/**
 * The only way to read the secret part of the curriculum (content_keys: solutions, hidden tests, right options). It
 * opens a transaction as content_reader (migration 0012), which can read the three content tables and nothing else.
 * For grading, the tutor and the author console only; a learner request goes through withUser, whose role has no
 * privilege on content_keys. Needs a connection that may switch to content_reader: the owner, as on Vercel.
 */
export async function withContentKeys<T>(database: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return database.transaction(async (tx) => {
    await tx.execute(sql`set local role content_reader`);
    return fn(tx);
  });
}

/**
 * The only way to write a draft (#8): a transaction as content_author (migration 0018), with the author named in
 * app.author (a user id, or `author-key:<id>` for an API key). Row-level security then lets it read the curriculum
 * except the published exam and placement banks, and write only its own drafts and their secret part: no other table,
 * no publish. Publishing and the checks' reports stay on the owner connection.
 */
export async function withContentAuthor<T>(database: Db, author: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!author) throw new Error("withContentAuthor: author is required");
  return database.transaction(async (tx) => {
    await tx.execute(sql`set local role content_author`);
    await tx.execute(sql`select set_config('app.author', ${author}, true)`);
    return fn(tx);
  });
}

/**
 * Publishing (#8, migration 0018): a transaction as content_publisher, which may turn drafts into a release, store a
 * check's report on a draft and delete a draft, and nothing else. Inside a transaction already open (the import's), it
 * switches that one.
 */
export async function withContentPublisher<T>(database: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return database.transaction(async (tx) => {
    await tx.execute(sql`set local role content_publisher`);
    return fn(tx);
  });
}

/** A `select 1` as the application role: the health check (`/api/health`). Throws when the database does not answer. */
export async function pingDatabase(database: Db): Promise<void> {
  await database.execute(sql`select 1`);
}
