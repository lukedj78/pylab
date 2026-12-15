import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  ContentPublishError,
  contentRepository,
  type NewContentDraft,
  profileRepository,
  withContentKeys,
  withUser,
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

const item = (version: number, prompt = "Print hello."): NewContentDraft => ({
  id: "ex-p1-01",
  version,
  type: "item",
  band: "P1",
  position: 0,
  public: { kind: "code_exercise", id: "ex-p1-01", prompt: { en: prompt, it: prompt } },
  secret: { solution: 'print("hello")', hiddenTests: [{ name: "hidden", stdout: "hello" }] },
  createdBy: "import",
});

const objective: NewContentDraft = {
  id: "P1.BAS.1",
  version: 1,
  type: "objective",
  band: "P1",
  public: { id: "P1.BAS.1" },
  createdBy: "import",
};

/** A database with release 1 published: one item (with its key) and one objective. Left on the owner role. */
async function published() {
  const { pg, db } = await testDatabase();
  await pg.exec("reset role"); // writing content is the owner's (the author console, the import script)
  await contentRepository.saveDraft(db, item(1));
  await contentRepository.saveDraft(db, objective);
  const release = await contentRepository.publish(db, {
    entries: [
      { id: "ex-p1-01", version: 1 },
      { id: "P1.BAS.1", version: 1 },
    ],
    publishedBy: "import",
  });
  return { pg, db, release };
}

describe("the learner role and the secret part", () => {
  it("app_rls cannot read content_keys, by hand or inside withUser", async () => {
    const { pg, db } = await published();
    await pg.exec("set role app_rls");
    await expect(pg.query("select * from content_keys")).rejects.toThrow(/permission denied/);
    await refusedWith(
      withUser(db, USER_A, (tx) => tx.execute(sql`select secret from content_keys`)),
      /permission denied/,
    );
    await expect(
      pg.query("select count(*) from content_entries e join content_keys k on k.entry_id = e.id"),
    ).rejects.toThrow(/permission denied/);
  });

  it("app_rls reads the public part and the releases, and changes none of the three tables", async () => {
    const { pg } = await published();
    await pg.exec("set role app_rls");
    expect((await pg.query("select id from content_entries order by id")).rows).toEqual([
      { id: "P1.BAS.1" },
      { id: "ex-p1-01" },
    ]);
    expect((await pg.query("select number from content_releases")).rows).toEqual([{ number: 1 }]);
    await expect(
      pg.query(
        `insert into content_entries (id, version, type, public, created_by) values ('x', 1, 'item', '{}', 'me')`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(pg.query("update content_entries set position = 1")).rejects.toThrow(/permission denied/);
    await expect(pg.query("delete from content_entries")).rejects.toThrow(/permission denied/);
    await expect(pg.query("insert into content_releases (published_by) values ('me')")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      pg.query(`insert into content_keys (entry_id, version, secret) values ('x', 1, '{}')`),
    ).rejects.toThrow(/permission denied/);
  });

  it("app_rls is not a member of content_reader, and content_reader reads no learner data", async () => {
    const { pg, db } = await published();
    const { rows } = await pg.query<{ member: boolean }>(
      "select pg_has_role('app_rls', 'content_reader', 'MEMBER') as member",
    );
    expect(rows).toEqual([{ member: false }]);
    await profileRepository.upsert(db, USER_A, { overallBand: "P1" });
    for (const table of ["user_profiles", "code_submissions", "exam_responses", '"user"', "session", "account"]) {
      await refusedWith(
        withContentKeys(db, (tx) => tx.execute(sql.raw(`select * from ${table}`))),
        /permission denied/,
        table,
      );
    }
    await refusedWith(
      withContentKeys(db, (tx) => tx.execute(sql`update content_keys set secret = '{}'`)),
      /permission denied/,
    );
  });

  it("withContentKeys reads the secret part", async () => {
    const { db } = await published();
    const loaded = await contentRepository.loadPublished(db);
    expect(loaded?.release).toBe(1);
    const row = loaded?.entries.find((entry) => entry.id === "ex-p1-01");
    expect(row).toMatchObject({ type: "item", band: "P1", version: 1, secret: item(1).secret });
    expect(loaded?.entries.find((entry) => entry.id === "P1.BAS.1")?.secret).toBeNull();
  });
});

describe("published content never changes", () => {
  it("refuses to change or delete a published entry or its key", async () => {
    const { pg } = await published();
    await expect(pg.query(`update content_entries set public = '{"id":"x"}' where id = 'ex-p1-01'`)).rejects.toThrow(
      /publish a new version/,
    );
    await expect(pg.query("update content_entries set position = 5 where id = 'ex-p1-01'")).rejects.toThrow(
      /publish a new version/,
    );
    await expect(pg.query("update content_entries set status = 'draft', release = null")).rejects.toThrow(
      /publish a new version/,
    );
    await expect(pg.query("delete from content_entries where id = 'ex-p1-01'")).rejects.toThrow(
      /only a draft can be deleted/,
    );
    await expect(pg.query(`update content_keys set secret = '{"solution":"x"}'`)).rejects.toThrow(
      /can no longer change/,
    );
    await expect(pg.query("delete from content_keys")).rejects.toThrow(/can no longer change/);
    await expect(
      pg.query(`insert into content_keys (entry_id, version, secret) values ('P1.BAS.1', 1, '{"answer":0}')`),
    ).rejects.toThrow(/can no longer change/);
  });

  it("a correction is a new version: the old one is retired, keeps its content and stays readable by version", async () => {
    const { pg, db } = await published();
    await contentRepository.saveDraft(db, item(2, "Print hello, twice."));
    expect(
      await contentRepository.publish(db, { entries: [{ id: "ex-p1-01", version: 2 }], publishedBy: "luca" }),
    ).toBe(2);
    const { rows } = await pg.query<{ version: number; status: string; release: number; prompt: string }>(
      "select version, status, release, public->'prompt'->>'en' as prompt from content_entries where id = 'ex-p1-01' order by version",
    );
    expect(rows).toEqual([
      { version: 1, status: "retired", release: 1, prompt: "Print hello." },
      { version: 2, status: "published", release: 2, prompt: "Print hello, twice." },
    ]);
    const loaded = await contentRepository.loadPublished(db);
    expect(loaded?.release).toBe(2);
    expect(loaded?.entries.map((entry) => `${entry.id}@${entry.version}`).sort()).toEqual(["P1.BAS.1@1", "ex-p1-01@2"]);
    await expect(pg.query("update content_entries set status = 'published' where version = 1")).rejects.toThrow(
      /publish a new version/,
    );
  });

  it("keeps at most one published version per id", async () => {
    const { pg, db } = await published();
    await contentRepository.saveDraft(db, item(2));
    await expect(
      pg.query("update content_entries set status = 'published', release = 1 where id = 'ex-p1-01' and version = 2"),
    ).rejects.toThrow(/content_entries_one_published_idx/);
  });

  it("a draft can change and be deleted, its key with it", async () => {
    const { pg, db } = await published();
    await contentRepository.saveDraft(db, item(2));
    await contentRepository.saveDraft(db, item(2, "Changed."));
    await pg.query("delete from content_entries where id = 'ex-p1-01' and version = 2");
    expect((await pg.query("select version from content_keys")).rows).toEqual([{ version: 1 }]);
  });
});

describe("contentRepository", () => {
  it("has no release before the first publish", async () => {
    const { pg, db } = await testDatabase();
    await pg.exec("reset role");
    expect(await contentRepository.latestRelease(db)).toBeNull();
    expect(await contentRepository.loadPublished(db)).toBeNull();
    await contentRepository.saveDraft(db, item(1));
    expect(await contentRepository.loadPublished(db)).toBeNull();
  });

  it("reads the latest release number as the application role too (the loader's cheap check)", async () => {
    const { pg, db } = await published();
    await pg.exec("set role app_rls");
    expect(await contentRepository.latestRelease(db)).toBe(1);
  });

  it("publishes all or nothing", async () => {
    const { pg, db } = await published();
    await contentRepository.saveDraft(db, item(2));
    await expect(
      contentRepository.publish(db, {
        entries: [
          { id: "ex-p1-01", version: 2 },
          { id: "P1.BAS.1", version: 1 }, // already published: not a draft
        ],
        publishedBy: "luca",
      }),
    ).rejects.toThrow(ContentPublishError);
    expect(await contentRepository.latestRelease(db)).toBe(1);
    const { rows } = await pg.query(
      "select version, status from content_entries where id = 'ex-p1-01' order by version",
    );
    expect(rows).toEqual([
      { version: 1, status: "published" },
      { version: 2, status: "draft" },
    ]);
    await expect(contentRepository.publish(db, { entries: [], publishedBy: "luca" })).rejects.toThrow(
      /nothing to publish/,
    );
    await expect(
      contentRepository.publish(db, {
        entries: [
          { id: "ex-p1-01", version: 2 },
          { id: "ex-p1-01", version: 3 },
        ],
        publishedBy: "luca",
      }),
    ).rejects.toThrow(/named twice/);
  });

  it("refuses to write a draft over a published version", async () => {
    const { db } = await published();
    await refusedWith(contentRepository.saveDraft(db, item(1, "Sneaky.")), /publish a new version/);
  });

  it("imports a whole release in one transaction: a bad draft leaves nothing behind", async () => {
    const { pg, db } = await testDatabase();
    await pg.exec("reset role");
    const release = await contentRepository.importRelease(db, {
      drafts: [item(1), objective],
      publishedBy: "import",
      note: "first",
    });
    expect(release).toBe(1);
    const { rows: keys } = await pg.query("select entry_id from content_keys");
    expect(keys).toEqual([{ entry_id: "ex-p1-01" }]);
    // The second release repeats an id and version that already exist: the whole of it is refused, the first stays.
    await expect(
      contentRepository.importRelease(db, {
        drafts: [{ ...objective, id: "P1.BAS.2", public: { id: "P1.BAS.2" } }, item(1)],
        publishedBy: "import",
      }),
    ).rejects.toThrow();
    expect(await contentRepository.latestRelease(db)).toBe(1);
    const { rows } = await pg.query("select id from content_entries order by id");
    expect(rows).toEqual([{ id: "P1.BAS.1" }, { id: "ex-p1-01" }]);
  });

  it("reads exact versions with their secret, retired ones included", async () => {
    const { pg, db } = await published();
    await contentRepository.saveDraft(db, item(2, "Print hello twice."));
    await contentRepository.publish(db, { entries: [{ id: "ex-p1-01", version: 2 }], publishedBy: "luca" });
    const rows = await contentRepository.readVersions(db, [
      { id: "ex-p1-01", version: 1 },
      { id: "ex-p1-01", version: 2 },
      { id: "ex-p1-01", version: 9 },
      { id: "P1.BAS.1", version: 1 },
    ]);
    expect(rows.map((row) => `${row.id}@${row.version}`).sort()).toEqual(["P1.BAS.1@1", "ex-p1-01@1", "ex-p1-01@2"]);
    expect(rows.find((row) => row.id === "ex-p1-01" && row.version === 1)?.secret).toMatchObject({
      solution: 'print("hello")',
    });
    expect(rows.find((row) => row.id === "P1.BAS.1")?.secret ?? null).toBeNull();
    expect(await contentRepository.readVersions(db, [])).toEqual([]);
    // The server reads it as the application role through the keys door; a plain query of that role still cannot.
    await pg.exec("set role app_rls");
    expect(await contentRepository.readVersions(db, [{ id: "ex-p1-01", version: 1 }])).toHaveLength(1);
    await expect(pg.query("select * from content_keys")).rejects.toThrow();
  });

  it("lets exam answers and code submissions store the item version", async () => {
    const { pg } = await testDatabase();
    const { rows } = await pg.query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns
       where column_name in ('item_version', 'form_content_version') order by table_name`,
    );
    expect(rows).toEqual([
      { table_name: "code_submissions", column_name: "item_version" },
      { table_name: "exam_attempts", column_name: "form_content_version" },
      { table_name: "exam_responses", column_name: "item_version" },
    ]);
  });
});
