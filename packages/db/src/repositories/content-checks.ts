import { desc, eq } from "drizzle-orm";
import type { Db } from "../client.ts";
import { type ContentCheckProblemRow, contentCheckRuns } from "../schema/settings.ts";

export type ContentCheckRunRow = typeof contentCheckRuns.$inferSelect;

export type NewContentCheckRun = {
  release: number;
  source: "publish" | "manual";
  scope: "full" | "partial";
  ok: boolean;
  runs: number;
  scanned: number;
  problems: ContentCheckProblemRow[];
  ranBy?: string | null;
};

/** The outcome of the content checks, kept run by run (append only). Not user-owned; admin pages read it. */
export const contentCheckRepository = {
  record: async (db: Db, run: NewContentCheckRun) => {
    await db.insert(contentCheckRuns).values({ ...run, ranBy: run.ranBy ?? null });
  },
  /** The latest run that looked at everything, or null if none has. */
  latestFull: async (db: Db): Promise<ContentCheckRunRow | null> => {
    const [row] = await db
      .select()
      .from(contentCheckRuns)
      .where(eq(contentCheckRuns.scope, "full"))
      .orderBy(desc(contentCheckRuns.ranAt))
      .limit(1);
    return row ?? null;
  },
  /** The latest run of any scope. */
  latest: async (db: Db): Promise<ContentCheckRunRow | null> => {
    const [row] = await db.select().from(contentCheckRuns).orderBy(desc(contentCheckRuns.ranAt)).limit(1);
    return row ?? null;
  },
};
