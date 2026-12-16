import { sql } from "drizzle-orm";
import { boolean, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth.ts";

/**
 * Settings an admin sets from the app (migration 0015): one row per key, the value as JSON. A key with no row has its
 * default, kept in the code that reads it. No user data and no row-level security, like `admin_audit`; every change is
 * also written to `admin_audit` by the service that makes it. The application role may add, read and update rows.
 */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  /** Who last changed it; null once that account is deleted. */
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
});

/** One problem a content check found: ids and check names only, never a program, a test or an output. */
export type ContentCheckProblemRow = { id: string; check: string; detail: string };

/**
 * The outcome of each run of the content checks (#7): at publish (`publish`, `partial` unless it is the first release)
 * and from the admin's "Check everything" (`manual`, `full`). Kept so the Overview shows what fails without a nightly
 * job. No user data and no row-level security; the application role may add and read rows, not change them.
 */
export const contentCheckRuns = pgTable("content_check_runs", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  /** The published release the run looked at (for a publish: the one it made). */
  release: integer("release").notNull(),
  source: text("source").notNull(),
  scope: text("scope").notNull(),
  ok: boolean("ok").notNull(),
  runs: integer("runs").notNull().default(0),
  scanned: integer("scanned").notNull().default(0),
  problems: jsonb("problems").$type<ContentCheckProblemRow[]>().notNull().default(sql`'[]'::jsonb`),
  ranAt: timestamp("ran_at", { withTimezone: true }).notNull().defaultNow(),
  /** Who ran it; null for a publish from the command line, or once that account is deleted. */
  ranBy: text("ran_by").references(() => user.id, { onDelete: "set null" }),
});
