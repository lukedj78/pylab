import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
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
