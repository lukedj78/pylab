import { and, eq, inArray, max, or, sql } from "drizzle-orm";
import { type Db, withContentKeys } from "../client.ts";
import { type ContentType, contentEntries, contentKeys, contentReleases } from "../schema/content.ts";
import type { BANDS } from "../schema/enums.ts";

type Band = (typeof BANDS)[number];

/** One published entry as the loader reads it: the public part and, for an item, its secret part. */
export type ContentRow = {
  id: string;
  version: number;
  type: ContentType;
  band: Band | null;
  position: number;
  public: Record<string, unknown>;
  secret: Record<string, unknown> | null;
};

export type PublishedContent = { release: number; entries: ContentRow[] };

export type NewContentDraft = {
  id: string;
  version: number;
  type: ContentType;
  band: Band | null;
  position?: number;
  public: Record<string, unknown>;
  /** The secret part of an item; validated by @pylab/curriculum's content schemas before it gets here. */
  secret?: Record<string, unknown>;
  createdBy: string;
};

export class ContentPublishError extends Error {}

/**
 * The curriculum in the database (migration 0012). Reading what is published needs the secret part too, so it runs
 * as content_reader (withContentKeys); writing drafts and publishing run on the owner connection (the author console
 * and the import script), never inside withUser, whose role may only read the public part.
 */
export const contentRepository = {
  /** The newest release number, or null before the first publish: the one cheap query the loader repeats. */
  async latestRelease(db: Db): Promise<number | null> {
    const [row] = await db.select({ number: max(contentReleases.number) }).from(contentReleases);
    return row?.number ?? null;
  },

  /**
   * Every published entry with its secret part, and the release they make up, read in one statement (one snapshot,
   * so a publish that lands meanwhile cannot mix two releases). Null before the first publish.
   */
  async loadPublished(db: Db): Promise<PublishedContent | null> {
    return withContentKeys(db, async (tx) => {
      const rows = await tx
        .select({
          release: sql<number | null>`(select max(${contentReleases.number}) from ${contentReleases})`,
          id: contentEntries.id,
          version: contentEntries.version,
          type: contentEntries.type,
          band: contentEntries.band,
          position: contentEntries.position,
          public: contentEntries.public,
          secret: contentKeys.secret,
        })
        .from(contentEntries)
        .leftJoin(
          contentKeys,
          and(eq(contentKeys.entryId, contentEntries.id), eq(contentKeys.version, contentEntries.version)),
        )
        .where(eq(contentEntries.status, "published"));
      const release =
        rows[0]?.release ?? (await tx.select({ n: max(contentReleases.number) }).from(contentReleases))[0]?.n;
      if (release === null || release === undefined) return null;
      return { release: Number(release), entries: rows.map(({ release: _release, ...row }) => row) };
    });
  },

  /**
   * Writes a draft version as a whole: its public part and its secret part (none given: any key it had is removed). A
   * published or retired version cannot be written again (0012). Checking the content (@pylab/curriculum
   * buildContent, the sandbox checks of #208) is the caller's job before `publish`.
   */
  async saveDraft(db: Db, draft: NewContentDraft): Promise<void> {
    await db.transaction(async (tx) => {
      const entry = {
        id: draft.id,
        version: draft.version,
        type: draft.type,
        band: draft.band,
        position: draft.position ?? 0,
        public: draft.public,
        createdBy: draft.createdBy,
      };
      await tx
        .insert(contentEntries)
        .values(entry)
        .onConflictDoUpdate({
          target: [contentEntries.id, contentEntries.version],
          set: { type: entry.type, band: entry.band, position: entry.position, public: entry.public },
        });
      if (draft.secret) {
        await tx
          .insert(contentKeys)
          .values({ entryId: draft.id, version: draft.version, secret: draft.secret })
          .onConflictDoUpdate({ target: [contentKeys.entryId, contentKeys.version], set: { secret: draft.secret } });
      } else {
        await tx
          .delete(contentKeys)
          .where(and(eq(contentKeys.entryId, draft.id), eq(contentKeys.version, draft.version)));
      }
    });
  },

  /**
   * Exact versions of entries, published, retired or draft, with their secret part: what grading an attempt that
   * started on a version needs after a newer one was published. Entries not found are left out.
   */
  async readVersions(db: Db, wanted: readonly { id: string; version: number }[]): Promise<ContentRow[]> {
    if (wanted.length === 0) return [];
    return withContentKeys(db, async (tx) => {
      const rows = await tx
        .select({
          id: contentEntries.id,
          version: contentEntries.version,
          type: contentEntries.type,
          band: contentEntries.band,
          position: contentEntries.position,
          public: contentEntries.public,
          secret: contentKeys.secret,
        })
        .from(contentEntries)
        .leftJoin(
          contentKeys,
          and(eq(contentKeys.entryId, contentEntries.id), eq(contentKeys.version, contentEntries.version)),
        )
        .where(or(...wanted.map((w) => and(eq(contentEntries.id, w.id), eq(contentEntries.version, w.version)))));
      return rows;
    });
  },

  /**
   * Writes many drafts and publishes them as one release, in one transaction: either the whole release exists or
   * nothing does. The import script and the test databases use it; a hand-written change goes through `saveDraft`.
   */
  async importRelease(
    db: Db,
    input: { drafts: readonly NewContentDraft[]; publishedBy: string; note?: string },
  ): Promise<number> {
    return db.transaction(async (tx) => {
      const database = tx as unknown as Db;
      for (let from = 0; from < input.drafts.length; from += 200) {
        const chunk = input.drafts.slice(from, from + 200);
        await tx.insert(contentEntries).values(
          chunk.map((draft) => ({
            id: draft.id,
            version: draft.version,
            type: draft.type,
            band: draft.band,
            position: draft.position ?? 0,
            public: draft.public,
            createdBy: draft.createdBy,
          })),
        );
        const keyed = chunk.filter((draft) => draft.secret);
        if (keyed.length > 0) {
          await tx
            .insert(contentKeys)
            .values(keyed.map((draft) => ({ entryId: draft.id, version: draft.version, secret: draft.secret ?? {} })));
        }
      }
      return contentRepository.publish(database, {
        entries: input.drafts.map((draft) => ({ id: draft.id, version: draft.version })),
        publishedBy: input.publishedBy,
        note: input.note,
      });
    });
  },

  /**
   * Publishes drafts as one new release: the published version of each id is retired, then each draft becomes the
   * published one. All or nothing: a version that is not a draft, or an id named twice, aborts the whole release.
   */
  async publish(
    db: Db,
    input: { entries: readonly { id: string; version: number }[]; publishedBy: string; note?: string },
  ): Promise<number> {
    if (input.entries.length === 0) throw new ContentPublishError("nothing to publish");
    const ids = input.entries.map((entry) => entry.id);
    if (new Set(ids).size !== ids.length) throw new ContentPublishError("an id is named twice in one release");
    return db.transaction(async (tx) => {
      // One publish at a time: release numbers then commit in order, so a loader that saw release n never misses
      // n - 1 committing after it. Readers are not blocked (EXCLUSIVE allows SELECT).
      await tx.execute(sql`lock table ${contentReleases} in exclusive mode`);
      const [release] = await tx
        .insert(contentReleases)
        .values({ publishedBy: input.publishedBy, note: input.note ?? null })
        .returning({ number: contentReleases.number });
      if (!release) throw new ContentPublishError("no release created");
      await tx
        .update(contentEntries)
        .set({ status: "retired" })
        .where(and(eq(contentEntries.status, "published"), inArray(contentEntries.id, ids)));
      for (const entry of input.entries) {
        const published = await tx
          .update(contentEntries)
          .set({ status: "published", release: release.number })
          .where(
            and(
              eq(contentEntries.id, entry.id),
              eq(contentEntries.version, entry.version),
              eq(contentEntries.status, "draft"),
            ),
          )
          .returning({ id: contentEntries.id });
        if (published.length !== 1) {
          throw new ContentPublishError(`${entry.id} version ${entry.version} is not a draft`);
        }
      }
      return release.number;
    });
  },
};
