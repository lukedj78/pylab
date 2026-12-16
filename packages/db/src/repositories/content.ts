import { and, desc, eq, inArray, max, or, sql } from "drizzle-orm";
import { type Db, type Tx, withContentAuthor, withContentKeys, withContentPublisher } from "../client.ts";
import { user } from "../schema/auth.ts";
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

/** A draft as the author console and the author API show it, with the last report of its checks. */
export type DraftRow = ContentRow & {
  createdBy: string;
  updatedAt: Date;
  verification: Record<string, unknown> | null;
};

/** A draft as content_author writes it: always in its own name (app.author), never a status or a report. */
export type AuthorDraft = Omit<NewContentDraft, "createdBy">;

const rowColumns = {
  id: contentEntries.id,
  version: contentEntries.version,
  type: contentEntries.type,
  band: contentEntries.band,
  position: contentEntries.position,
  public: contentEntries.public,
  secret: contentKeys.secret,
};

const draftColumns = {
  ...rowColumns,
  createdBy: contentEntries.createdBy,
  updatedAt: contentEntries.updatedAt,
  verification: contentEntries.verification,
};

const keyJoin = and(eq(contentKeys.entryId, contentEntries.id), eq(contentKeys.version, contentEntries.version));

/** Writes a draft's two parts in one transaction (the owner's, or content_author's under its policies). */
async function writeDraft(tx: Tx, draft: NewContentDraft): Promise<void> {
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
    await tx.delete(contentKeys).where(and(eq(contentKeys.entryId, draft.id), eq(contentKeys.version, draft.version)));
  }
}

/**
 * The curriculum in the database (migration 0012). Reading what is published needs the secret part too, so it runs
 * as content_reader (withContentKeys). Drafts are written as content_author (withContentAuthor: the author console and
 * the author API, #8) or by the owner (the import script); publishing, a check's report and an admin's delete run as
 * content_publisher (withContentPublisher). Never inside withUser, whose role may only read the public part.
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
    await db.transaction((tx) => writeDraft(tx, draft));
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
    input: {
      entries: readonly { id: string; version: number }[];
      publishedBy: string;
      note?: string;
      /**
       * The release the caller checked these drafts against (null: none yet): when another publish has landed since,
       * nothing is published. Left out, any.
       */
      expectLatest?: number | null;
      /**
       * Looks at the drafts as they are now, locked until the publish commits, and throws to refuse them: what makes
       * sure the content published is the content that was checked (a draft rewritten during its check is refused).
       */
      guard?: (drafts: readonly DraftRow[]) => void;
    },
  ): Promise<number> {
    if (input.entries.length === 0) throw new ContentPublishError("nothing to publish");
    const ids = input.entries.map((entry) => entry.id);
    if (new Set(ids).size !== ids.length) throw new ContentPublishError("an id is named twice in one release");
    return withContentPublisher(db, async (tx) => {
      // One publish at a time: release numbers then commit in order, so a loader that saw release n never misses
      // n - 1 committing after it. Readers are not blocked (EXCLUSIVE allows SELECT).
      await tx.execute(sql`lock table ${contentReleases} in exclusive mode`);
      if (input.expectLatest !== undefined) {
        const [latest] = await tx.select({ number: max(contentReleases.number) }).from(contentReleases);
        if ((latest?.number ?? null) !== input.expectLatest) {
          throw new ContentPublishError("another release was published since these drafts were checked");
        }
      }
      // A draft never replaces a newer published version of its id (an old draft would roll it back).
      const newer = await tx
        .select({ id: contentEntries.id, version: contentEntries.version })
        .from(contentEntries)
        .where(and(eq(contentEntries.status, "published"), inArray(contentEntries.id, ids)));
      for (const row of newer) {
        const wanted = input.entries.find((entry) => entry.id === row.id);
        if (wanted && row.version > wanted.version) {
          throw new ContentPublishError(`${row.id} version ${row.version} is newer than ${wanted.version}`);
        }
      }
      if (input.guard) {
        // Locking the entries holds off a draft being written again (it changes its entry row first) until we commit.
        const wantedRows = or(
          ...input.entries.map((e) => and(eq(contentEntries.id, e.id), eq(contentEntries.version, e.version))),
        );
        await tx
          .select({ id: contentEntries.id })
          .from(contentEntries)
          .where(and(eq(contentEntries.status, "draft"), wantedRows))
          .for("update");
        const drafts = await tx
          .select(draftColumns)
          .from(contentEntries)
          .leftJoin(contentKeys, keyJoin)
          .where(and(eq(contentEntries.status, "draft"), wantedRows));
        input.guard(drafts);
      }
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

  /**
   * Writes a draft as content_author (#8), in the name of `author` (a user id or `author-key:<id>`). The database
   * refuses anything that is not the author's own draft: a published version, someone else's draft, another table.
   */
  async saveAuthorDraft(db: Db, author: string, draft: AuthorDraft): Promise<void> {
    await withContentAuthor(db, author, (tx) => writeDraft(tx, { ...draft, createdBy: author }));
  },

  /**
   * What `author` may read of one id, as content_author: the published version (none for a published exam or
   * placement entry, which it cannot see) and its own newest draft.
   */
  async readAsAuthor(
    db: Db,
    author: string,
    id: string,
  ): Promise<{ published: ContentRow | null; draft: DraftRow | null }> {
    return withContentAuthor(db, author, async (tx) => {
      const rows = await tx
        .select({ ...draftColumns, status: contentEntries.status })
        .from(contentEntries)
        .leftJoin(contentKeys, keyJoin)
        .where(
          and(
            eq(contentEntries.id, id),
            or(
              eq(contentEntries.status, "published"),
              and(eq(contentEntries.status, "draft"), eq(contentEntries.createdBy, author)),
            ),
          ),
        )
        .orderBy(desc(contentEntries.version));
      const published = rows.find((row) => row.status === "published");
      const draft = rows.find((row) => row.status === "draft");
      return {
        published: published
          ? {
              id: published.id,
              version: published.version,
              type: published.type,
              band: published.band,
              position: published.position,
              public: published.public,
              secret: published.secret,
            }
          : null,
        draft: draft
          ? {
              id: draft.id,
              version: draft.version,
              type: draft.type,
              band: draft.band,
              position: draft.position,
              public: draft.public,
              secret: draft.secret,
              createdBy: draft.createdBy,
              updatedAt: draft.updatedAt,
              verification: draft.verification,
            }
          : null,
      };
    });
  },

  /** Deletes one of `author`'s own drafts, as content_author. False when there was none to delete. */
  async deleteAuthorDraft(db: Db, author: string, id: string, version: number): Promise<boolean> {
    return withContentAuthor(db, author, async (tx) => {
      const gone = await tx
        .delete(contentEntries)
        .where(and(eq(contentEntries.id, id), eq(contentEntries.version, version), eq(contentEntries.status, "draft")))
        .returning({ id: contentEntries.id });
      return gone.length > 0;
    });
  },

  /** Deletes any draft (an admin clearing someone else's), as content_publisher. */
  async deleteDraft(db: Db, id: string, version: number): Promise<boolean> {
    return withContentPublisher(db, async (tx) => {
      const gone = await tx
        .delete(contentEntries)
        .where(and(eq(contentEntries.id, id), eq(contentEntries.version, version), eq(contentEntries.status, "draft")))
        .returning({ id: contentEntries.id });
      return gone.length > 0;
    });
  },

  /** The highest version of an id in any status and its type, or null for a new id: the next draft takes the one after. */
  async latestOf(db: Db, id: string): Promise<{ version: number; type: ContentType } | null> {
    return withContentKeys(db, async (tx) => {
      const [row] = await tx
        .select({ version: contentEntries.version, type: contentEntries.type })
        .from(contentEntries)
        .where(eq(contentEntries.id, id))
        .orderBy(desc(contentEntries.version))
        .limit(1);
      return row ?? null;
    });
  },

  /** The version of an id that is published now, or null. */
  async latestPublishedVersion(db: Db, id: string): Promise<number | null> {
    const [row] = await db
      .select({ version: contentEntries.version })
      .from(contentEntries)
      .where(and(eq(contentEntries.id, id), eq(contentEntries.status, "published")));
    return row?.version ?? null;
  },

  /** The published version of one id with its secret part, whatever its type: the admin's editor. */
  async readPublished(db: Db, id: string): Promise<ContentRow | null> {
    return withContentKeys(db, async (tx) => {
      const [row] = await tx
        .select(rowColumns)
        .from(contentEntries)
        .leftJoin(contentKeys, keyJoin)
        .where(and(eq(contentEntries.id, id), eq(contentEntries.status, "published")));
      return row ?? null;
    });
  },

  /**
   * The published entries an author API key wrote (#8): code no person has reviewed, so the admin's checks run it in the
   * sandbox, never on the trusted runner.
   */
  async keyAuthoredPublished(db: Db): Promise<Set<string>> {
    const rows = await db
      .select({ id: contentEntries.id })
      .from(contentEntries)
      .where(and(eq(contentEntries.status, "published"), sql`${contentEntries.createdBy} like 'author-key:%'`));
    return new Set(rows.map((row) => row.id));
  },

  /** The names of the people who have drafts open, by user id (keys are named by the author key list). */
  async authorNames(db: Db): Promise<Map<string, string>> {
    const rows = await db
      .selectDistinct({ id: user.id, name: user.name })
      .from(contentEntries)
      .innerJoin(user, eq(user.id, contentEntries.createdBy))
      .where(eq(contentEntries.status, "draft"));
    return new Map(rows.map((row) => [row.id, row.name]));
  },

  /** Every draft, newest change first, with its secret part and its last report: the author console's list. */
  async listDrafts(db: Db): Promise<DraftRow[]> {
    return withContentKeys(db, (tx) =>
      tx
        .select(draftColumns)
        .from(contentEntries)
        .leftJoin(contentKeys, keyJoin)
        .where(eq(contentEntries.status, "draft"))
        .orderBy(desc(contentEntries.updatedAt), contentEntries.id),
    );
  },

  /** Exact draft versions with their secret part; versions that are not drafts are left out. */
  async readDrafts(db: Db, wanted: readonly { id: string; version: number }[]): Promise<DraftRow[]> {
    if (wanted.length === 0) return [];
    return withContentKeys(db, (tx) =>
      tx
        .select(draftColumns)
        .from(contentEntries)
        .leftJoin(contentKeys, keyJoin)
        .where(
          and(
            eq(contentEntries.status, "draft"),
            or(...wanted.map((w) => and(eq(contentEntries.id, w.id), eq(contentEntries.version, w.version)))),
          ),
        ),
    );
  },

  /** Stores the report of a draft's checks, as content_publisher: content_author may not write it. */
  async setVerification(
    db: Db,
    entry: { id: string; version: number },
    verification: Record<string, unknown>,
  ): Promise<void> {
    await withContentPublisher(db, (tx) =>
      tx
        .update(contentEntries)
        .set({ verification })
        .where(
          and(
            eq(contentEntries.id, entry.id),
            eq(contentEntries.version, entry.version),
            eq(contentEntries.status, "draft"),
          ),
        ),
    );
  },
};
