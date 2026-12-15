import { eq } from "drizzle-orm";
import type { Db } from "../client.ts";
import { appSettings } from "../schema/settings.ts";

/** Admin settings (migration 0015): a value per key, outside any user context. */
export const settingsRepository = {
  /** The stored value, or undefined when the key has no row (the caller applies its default). */
  get: async (db: Db, key: string): Promise<unknown | undefined> => {
    const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key));
    return row?.value;
  },

  set: async (db: Db, key: string, value: unknown, updatedBy: string | null) => {
    const now = new Date();
    await db
      .insert(appSettings)
      .values({ key, value, updatedAt: now, updatedBy })
      .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: now, updatedBy } });
  },
};
