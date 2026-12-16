import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  authorKeyRepository,
  contentRepository,
  type NewContentDraft,
  withContentAuthor,
  withContentKeys,
  withContentPublisher,
} from "../src/index.ts";
import { testDatabase, USER_A } from "./db.ts";

/** Drizzle wraps the database's error ("Failed query: …"); the reason is in its cause. */
async function refusedWith(promise: Promise<unknown>, reason: RegExp, label?: string) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, label).toBeInstanceOf(Error);
  const { message, cause } = error as Error & { cause?: Error };
  expect(`${message} ${cause?.message ?? ""}`, label).toMatch(reason);
}

const KEY = "author-key:11111111-1111-1111-1111-111111111111";
const OTHER = "author-key:22222222-2222-2222-2222-222222222222";

const entry = (id: string, type: NewContentDraft["type"], version = 1, createdBy = "import"): NewContentDraft => ({
  id,
  version,
  type,
  band: "P1",
  public: { id, prompt: { en: "Print hello.", it: "Stampa ciao." } },
  secret: { solution: 'print("hello")', hiddenTests: [{ name: "hidden", stdout: "hello" }] },
  createdBy,
});

/** Release 1: a practice item, an exam item and a placement item, each with its key. Left on the owner role. */
async function published() {
  const { pg, db } = await testDatabase();
  await pg.exec("reset role");
  for (const draft of [
    entry("ex-p1-01", "item"),
    entry("exam-p1-01", "exam_item"),
    entry("pl-p1-01", "placement_item"),
  ]) {
    await contentRepository.saveDraft(db, draft);
  }
  await contentRepository.publish(db, {
    entries: [
      { id: "ex-p1-01", version: 1 },
      { id: "exam-p1-01", version: 1 },
      { id: "pl-p1-01", version: 1 },
    ],
    publishedBy: "import",
  });
  return { pg, db };
}

describe("content_author (#8)", () => {
  it("reads the published practice bank with its key, never a published exam or placement entry", async () => {
    const { db } = await published();
    const seen = await withContentAuthor(db, KEY, async (tx) => {
      const entries = await tx.execute<{ id: string }>(sql`select id from content_entries order by id`);
      const keys = await tx.execute<{ entry_id: string }>(sql`select entry_id from content_keys order by entry_id`);
      return { entries: entries.rows.map((r) => r.id), keys: keys.rows.map((r) => r.entry_id) };
    });
    expect(seen).toEqual({ entries: ["ex-p1-01"], keys: ["ex-p1-01"] });
    const exam = await contentRepository.readAsAuthor(db, KEY, "exam-p1-01");
    expect(exam).toEqual({ published: null, draft: null });
    const practice = await contentRepository.readAsAuthor(db, KEY, "ex-p1-01");
    expect(practice.published?.secret).toMatchObject({ solution: 'print("hello")' });
  });

  it("writes its own drafts, exam drafts included, and reads them back", async () => {
    const { db } = await published();
    const { createdBy: _c, ...exam } = entry("exam-p1-01", "exam_item", 2);
    await contentRepository.saveAuthorDraft(db, KEY, exam);
    const read = await contentRepository.readAsAuthor(db, KEY, "exam-p1-01");
    expect(read.published).toBeNull();
    expect(read.draft).toMatchObject({ version: 2, createdBy: KEY, secret: { solution: 'print("hello")' } });
    // Another key sees neither the draft nor its secret part.
    expect(await contentRepository.readAsAuthor(db, OTHER, "exam-p1-01")).toEqual({ published: null, draft: null });
  });

  it("cannot change a published version, someone else's draft, a status, a release or a report", async () => {
    const { db } = await published();
    const { createdBy: _c, ...practice } = entry("ex-p1-01", "item", 2);
    await contentRepository.saveAuthorDraft(db, OTHER, practice);
    await refusedWith(
      contentRepository.saveAuthorDraft(db, KEY, { ...practice, public: { id: "ex-p1-01" } }),
      /row-level security|violates/,
      "someone else's draft",
    );
    await refusedWith(
      contentRepository.saveAuthorDraft(db, KEY, { ...practice, version: 1 }),
      /row-level security|violates|publish a new version/,
      "a published version",
    );
    const as = (query: ReturnType<typeof sql>) => withContentAuthor(db, OTHER, (tx) => tx.execute(query));
    await refusedWith(
      as(sql`update content_entries set status = 'published' where id = 'ex-p1-01' and version = 2`),
      /permission denied/,
    );
    await refusedWith(
      as(sql`update content_entries set verification = '{"ok":true}' where version = 2`),
      /permission denied/,
    );
    await refusedWith(
      as(
        sql`insert into content_entries (id, version, type, public, created_by, status, release) values ('x', 1, 'item', '{}', ${OTHER}, 'published', 1)`,
      ),
      /row-level security/,
      "a published row",
    );
    await refusedWith(
      as(
        sql`insert into content_entries (id, version, type, public, created_by, verification) values ('x', 1, 'item', '{}', ${OTHER}, '{"ok":true}')`,
      ),
      /row-level security/,
      "a draft with a report",
    );
    await refusedWith(
      as(
        sql`insert into content_entries (id, version, type, public, created_by) values ('x', 1, 'item', '{}', ${KEY})`,
      ),
      /row-level security/,
      "a draft in someone else's name",
    );
    // Deleting reaches only its own drafts: a published version is simply not among the rows it may delete.
    await as(sql`delete from content_entries where id = 'ex-p1-01'`);
    const left = await withContentKeys(db, (tx) =>
      tx.execute<{ version: number; status: string }>(
        sql`select version, status from content_entries where id = 'ex-p1-01' order by version`,
      ),
    );
    expect(left.rows).toEqual([{ version: 1, status: "published" }]);
  });

  it("cannot touch any other table", async () => {
    const { db } = await published();
    const as = (query: ReturnType<typeof sql>) => withContentAuthor(db, KEY, (tx) => tx.execute(query));
    for (const query of [
      sql`select * from "user"`,
      sql`select * from session`,
      sql`select * from author_keys`,
      sql`select * from admin_audit`,
      sql`select * from code_submissions`,
      sql`insert into admin_audit (action) values ('content-publish')`,
      sql`insert into content_releases (published_by) values ('key')`,
      sql`update content_releases set note = 'x'`,
    ]) {
      await refusedWith(as(query), /permission denied/);
    }
    // And the release numbers it may read do not move.
    expect(await contentRepository.latestRelease(db)).toBe(1);
  });

  it("content_publisher changes only what a publish and a check write, and no other table", async () => {
    const { db } = await published();
    const as = (query: ReturnType<typeof sql>) => withContentPublisher(db, (tx) => tx.execute(query));
    for (const query of [
      sql`select * from "user"`,
      sql`select * from author_keys`,
      sql`insert into admin_audit (action) values ('content-publish')`,
      sql`update content_entries set public = '{}' where id = 'ex-p1-01'`,
      sql`update content_keys set secret = '{}'`,
      sql`insert into content_entries (id, version, type, public, created_by) values ('x', 1, 'item', '{}', 'p')`,
    ]) {
      await refusedWith(as(query), /permission denied/);
    }
    // The triggers of 0012 hold too: a published version cannot go back to a draft.
    await refusedWith(
      as(sql`update content_entries set status = 'draft', release = null where id = 'ex-p1-01'`),
      /publish a new version/,
    );
  });

  it("a revoked key is found no more", async () => {
    const { db } = await published();
    const id = await authorKeyRepository.create(db, {
      name: "Claude",
      tokenHash: "h".repeat(64),
      prefix: "pylab_ak_ab",
      createdBy: USER_A,
    });
    expect(await authorKeyRepository.useActive(db, "h".repeat(64))).toEqual({ id, name: "Claude" });
    expect(await authorKeyRepository.revoke(db, id, USER_A)).toEqual({ name: "Claude" });
    expect(await authorKeyRepository.useActive(db, "h".repeat(64))).toBeNull();
    expect(await authorKeyRepository.revoke(db, id, USER_A)).toBeNull();
    const [row] = await authorKeyRepository.list(db);
    expect(row).toMatchObject({ id, name: "Claude", prefix: "pylab_ak_ab", createdBy: { id: USER_A, name: "Anna" } });
    expect(row?.revokedAt).toBeInstanceOf(Date);
    expect(row).not.toHaveProperty("tokenHash");
  });

  it("the owner sets the checks' report, and lists and reads drafts with their secret part", async () => {
    const { db } = await published();
    const { createdBy: _c, ...practice } = entry("ex-p1-01", "item", 2);
    await contentRepository.saveAuthorDraft(db, KEY, practice);
    await contentRepository.setVerification(db, { id: "ex-p1-01", version: 2 }, { ok: true });
    const [draft] = await contentRepository.listDrafts(db);
    expect(draft).toMatchObject({ id: "ex-p1-01", version: 2, createdBy: KEY, verification: { ok: true } });
    expect(await contentRepository.readDrafts(db, [{ id: "ex-p1-01", version: 1 }])).toEqual([]);
    expect(await contentRepository.latestOf(db, "ex-p1-01")).toEqual({ version: 2, type: "item" });
    expect(await contentRepository.latestOf(db, "ex-new")).toBeNull();
    expect(await contentRepository.latestPublishedVersion(db, "ex-p1-01")).toBe(1);
    expect((await contentRepository.readPublished(db, "exam-p1-01"))?.secret).toMatchObject({
      solution: 'print("hello")',
    });
    expect(await contentRepository.authorNames(db)).toEqual(new Map());
    await refusedWith(
      contentRepository.publish(db, { entries: [{ id: "ex-p1-01", version: 2 }], publishedBy: "x", expectLatest: 0 }),
      /another release/,
    );
    expect(await contentRepository.deleteAuthorDraft(db, OTHER, "ex-p1-01", 2)).toBe(false);
    expect(await contentRepository.deleteAuthorDraft(db, KEY, "ex-p1-01", 2)).toBe(true);
    expect(await contentRepository.listDrafts(db)).toEqual([]);
  });
});
