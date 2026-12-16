import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { type ContentRow, contentRowsOf } from "@pylab/curriculum";
import { fakeContent } from "@pylab/curriculum/testing";
import { adminAuditRepository, contentRepository, type Db, schema } from "@pylab/db";
import { createTrustedRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { importContent } from "../src/content-import.ts";
import {
  authenticateAuthorKey,
  type ContentAuthor,
  checkDrafts,
  checkPublishedContent,
  createAuthorKey,
  DraftNotFoundError,
  DraftNotReadyError,
  deleteDraft,
  InvalidDraftError,
  listAuthorKeys,
  listDrafts,
  listOwnDrafts,
  loadCurriculum,
  NotAllowedError,
  publishDrafts,
  readEntry,
  revokeAuthorKey,
  saveDraft,
} from "../src/index.ts";

// The checks' programs run here on a local python3 with the sandbox's harness and limits: what the sandbox runs.
const runner = createTrustedRunner({ client: localProcessClient() });

const admin = { kind: "user", userId: "admin-1", role: "admin" } as const satisfies ContentAuthor;
const author = { kind: "user", userId: "author-1", role: "author" } as const satisfies ContentAuthor;
const editor = { kind: "user", userId: "editor-1", role: "editor" } as const satisfies ContentAuthor;

let db: Db;
const rows = contentRowsOf(fakeContent());
const rowOf = (id: string) => {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error(`no ${id} in the fake content`);
  return row;
};
const firstOf = (type: ContentRow["type"]) => {
  const row = rows.find((r) => r.type === type && (r.public as { kind?: string }).kind === "code_exercise");
  if (!row) throw new Error(`no ${type} in the fake content`);
  return row;
};
/** A draft input from a published row, with some of its public part changed. */
const draftOf = (row: ContentRow, change: Record<string, unknown> = {}, secret?: Record<string, unknown>) => ({
  id: row.id,
  type: row.type,
  band: row.band,
  position: row.position,
  public: { ...(row.public as Record<string, unknown>), ...change },
  secret: secret ?? row.secret,
});

beforeEach(async () => {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified, role) values
    ('admin-1', 'Luca Rossi', 'luca@pylab.test', true, 'admin'),
    ('author-1', 'Marco', 'marco@pylab.test', true, 'author'),
    ('editor-1', 'Elena', 'elena@pylab.test', true, 'editor')`);
  db = owner as unknown as Db;
  await importContent(db, fakeContent(), { publishedBy: "test" });
}, 120_000);

async function newKey(name = "Claude") {
  const { id, token } = await createAuthorKey(admin, { name }, db);
  const key = await authenticateAuthorKey(token, db);
  if (!key) throw new Error("the key does not authenticate");
  return { id, token, key };
}

describe("author API keys (#8)", () => {
  it("are made and revoked by admins only, shown once, stored as a hash, and stop at once when revoked", async () => {
    const { id, token, key } = await newKey();
    expect(token).toMatch(/^pylab_ak_[A-Za-z0-9_-]{43}$/);
    expect(key).toEqual({ kind: "key", keyId: id, name: "Claude" });
    const [listed] = await listAuthorKeys(admin, db);
    expect(listed).toMatchObject({ id, name: "Claude", prefix: token.slice(0, 13), revokedAt: null });
    expect(JSON.stringify(listed)).not.toContain(token);
    await expect(createAuthorKey({ userId: "author-1", role: "author" }, { name: "x" }, db)).rejects.toBeInstanceOf(
      NotAllowedError,
    );
    await expect(listAuthorKeys({ userId: "editor-1", role: "editor" }, db)).rejects.toBeInstanceOf(NotAllowedError);
    await expect(revokeAuthorKey({ userId: "author-1", role: "author" }, id, db)).rejects.toBeInstanceOf(
      NotAllowedError,
    );

    expect(await revokeAuthorKey({ userId: "admin-1", role: "admin" }, id, db)).toBe(true);
    expect(await authenticateAuthorKey(token, db)).toBeNull();
    expect(await authenticateAuthorKey(`${token.slice(0, -1)}x`, db)).toBeNull();
    expect(await authenticateAuthorKey("Bearer nonsense", db)).toBeNull();
    const actions = (await adminAuditRepository.recent(db, 5)).map((entry) => entry.action);
    expect(actions).toEqual(["author-key-revoke", "author-key-create"]);
  });
});

describe("drafts (#8)", () => {
  it("an editor reads the drafts and writes none; an author writes, checks and publishes practice content", async () => {
    const item = firstOf("item");
    await expect(saveDraft(editor, draftOf(item), db)).rejects.toBeInstanceOf(NotAllowedError);

    const saved = await saveDraft(author, draftOf(item, { title: { en: "Renamed", it: "Rinominato" } }), db);
    expect(saved).toEqual({ id: item.id, version: 2 });
    // Saving again writes the same open draft, not a third version.
    expect(await saveDraft(author, draftOf(item, { title: { en: "Renamed!", it: "Rinominato!" } }), db)).toEqual(saved);

    const [listed] = await listDrafts({ userId: "editor-1", role: "editor" }, db);
    expect(listed).toMatchObject({
      id: item.id,
      version: 2,
      title: { en: "Renamed!" },
      author: { kind: "user", name: "Marco", mine: false },
      state: "unchecked",
      can: { check: false, publish: false, delete: false },
    });
    await expect(publishDrafts(author, [saved], db)).rejects.toMatchObject({ reason: "unchecked" });

    const outcome = await checkDrafts(author, [saved], { db, runner });
    expect(outcome).toMatchObject({ ok: true, problems: [], published: null });
    const [checked] = await listDrafts({ userId: "author-1", role: "author" }, db);
    expect(checked).toMatchObject({ state: "ok", can: { check: true, publish: true, delete: true } });

    const { release } = await publishDrafts(author, [saved], db);
    expect(release).toBe(2);
    expect((await loadCurriculum({ db })).getItem(item.id)?.title.en).toBe("Renamed!");
    expect(await listDrafts({ userId: "author-1", role: "author" }, db)).toEqual([]);
    const actions = (await adminAuditRepository.recent(db, 10)).map((entry) => entry.action);
    expect(actions).toEqual(["content-publish", "content-check", "content-draft-save", "content-draft-save"]);
  }, 120_000);

  it("refuses a draft that does not fit its schema or refers to nothing, and an id that changes type", async () => {
    const item = firstOf("item");
    await expect(saveDraft(author, draftOf(item, { solution: "print(1)" }), db)).rejects.toBeInstanceOf(
      InvalidDraftError,
    );
    await expect(saveDraft(author, draftOf(item, { objective: "P1.ZZZ.9" }), db)).rejects.toBeInstanceOf(
      InvalidDraftError,
    );
    await expect(saveDraft(author, { ...draftOf(item), type: "exam_item" }, db)).rejects.toThrow(
      /belongs to another type/,
    );
    await expect(saveDraft(author, { ...draftOf(item), id: "../etc" }, db)).rejects.toBeInstanceOf(InvalidDraftError);
    expect(await listDrafts({ userId: "author-1", role: "author" }, db)).toEqual([]);
  });

  it("stores a failing check by id and check, and a changed draft needs a new check", async () => {
    const item = firstOf("item");
    const broken = await saveDraft(
      author,
      draftOf(item, {}, { ...(item.secret as object), solution: "print('nope')" }),
      db,
    );
    const outcome = await checkDrafts(author, [broken], { db, runner });
    expect(outcome.ok).toBe(false);
    expect(outcome.problems).toContainEqual(expect.objectContaining({ id: item.id, check: "reference_passes" }));
    expect(JSON.stringify(outcome)).not.toContain("nope");
    const [listed] = await listDrafts({ userId: "author-1", role: "author" }, db);
    expect(listed).toMatchObject({ state: "problems", can: { publish: false } });
    await expect(publishDrafts(author, [broken], db)).rejects.toMatchObject({ reason: "problems" });

    await saveDraft(author, draftOf(item), db);
    const [fixed] = await listDrafts({ userId: "author-1", role: "author" }, db);
    expect(fixed?.state).toBe("changed");
    await checkDrafts(author, [broken], { db, runner });
    const [green] = await listDrafts({ userId: "author-1", role: "author" }, db);
    expect(green?.state).toBe("ok");
  }, 120_000);

  it("a green check is stale once another release is published, and a newer published version wins", async () => {
    const [one, two] = rows.filter((r) => r.type === "item" && (r.public as { kind: string }).kind === "code_exercise");
    if (!one || !two) throw new Error("two code exercises needed");
    const a = await saveDraft(author, draftOf(one, { title: { en: "A", it: "A" } }), db);
    const b = await saveDraft(admin, draftOf(two, { title: { en: "B", it: "B" } }), db);
    await checkDrafts(author, [a], { db, runner });
    await checkDrafts(admin, [b], { db, runner });
    await publishDrafts(admin, [b], db);
    await expect(publishDrafts(author, [a], db)).rejects.toMatchObject({ reason: "stale" });
  }, 120_000);

  it("a key's practice item goes out when every check is green; its exam item waits for an admin", async () => {
    const { key } = await newKey();
    const item = firstOf("item");
    const practice = await saveDraft(key, draftOf(item, { title: { en: "From a key", it: "Da una chiave" } }), db);
    const outcome = await checkDrafts(key, [practice], { db, runner });
    expect(outcome).toMatchObject({ ok: true, published: 2 });
    expect((await loadCurriculum({ db })).getItem(item.id)?.title.en).toBe("From a key");

    // An exam item: the key cannot read the published one, writes a new version blind, and only an admin publishes.
    const exam = firstOf("exam_item");
    expect(await readEntry(key, exam.id, db)).toEqual({ published: null, draft: null });
    const examDraft = await saveDraft(key, draftOf(exam, { title: { en: "New exam", it: "Nuovo esame" } }), db);
    const checked = await checkDrafts(key, [examDraft], { db, runner });
    expect(checked).toMatchObject({ ok: true, published: null });
    await expect(publishDrafts(key, [examDraft], db)).rejects.toBeInstanceOf(NotAllowedError);
    await expect(publishDrafts(author, [examDraft], db)).rejects.toBeInstanceOf(NotAllowedError);
    const [listed] = await listDrafts({ userId: "author-1", role: "author" }, db);
    expect(listed).toMatchObject({ id: exam.id, state: "ok", can: { publish: false } });
    expect(await publishDrafts(admin, [examDraft], db)).toEqual({ release: 3 });

    // The admin reads a published exam item to start its next version; an author does not.
    expect((await readEntry(admin, exam.id, db)).published?.secret).toBeTruthy();
    expect((await readEntry(author, exam.id, db)).published).toBeNull();
    expect((await readEntry(author, item.id, db)).published?.secret).toBeTruthy();
  }, 120_000);

  it("a key sees, checks and deletes only its own drafts; a revoked key can do nothing", async () => {
    const { id, token, key } = await newKey();
    const other = (await newKey("Script")).key;
    const item = firstOf("item");
    const mine = await saveDraft(key, draftOf(item), db);
    await expect(checkDrafts(other, [mine], { db, runner })).rejects.toBeInstanceOf(DraftNotFoundError);
    expect(await deleteDraft(other, mine, db)).toBe(false);
    expect(await listOwnDrafts(other, db)).toEqual([]);
    expect(await listOwnDrafts(key, db)).toEqual([{ ...mine, type: "item", state: "unchecked", problems: [] }]);
    const [listed] = await listDrafts({ userId: "admin-1", role: "admin" }, db);
    expect(listed?.author).toEqual({ kind: "key", name: "Claude", mine: false });

    await revokeAuthorKey({ userId: "admin-1", role: "admin" }, id, db);
    expect(await authenticateAuthorKey(token, db)).toBeNull();
    // An admin clears the revoked key's draft.
    expect(await deleteDraft(admin, mine, db)).toBe(true);
    expect(await listDrafts({ userId: "admin-1", role: "admin" }, db)).toEqual([]);
  });

  it("refuses a publish when the draft is gone or not checked", async () => {
    await expect(publishDrafts(author, [{ id: "ex-p1-01", version: 9 }], db)).rejects.toBeInstanceOf(
      DraftNotFoundError,
    );
    const saved = await saveDraft(author, draftOf(rowOf("ex-p1-01")), db);
    await expect(publishDrafts(author, [saved], db)).rejects.toBeInstanceOf(DraftNotReadyError);
  });
});

describe("what a key published, afterwards (#8)", () => {
  it("is checked in the sandbox by Check everything, never on the trusted runner", async () => {
    const { key } = await newKey();
    const item = firstOf("item");
    const saved = await saveDraft(key, draftOf(item), db);
    expect((await checkDrafts(key, [saved], { db, runner })).published).toBe(2);
    const seen: { trusted: string[]; sandbox: string[] } = { trusted: [], sandbox: [] };
    const spy = (into: string[]) => ({
      run: (request: Parameters<typeof runner.run>[0]) => {
        into.push(request.code);
        return runner.run(request);
      },
      constructs: (sources: readonly string[]) => runner.constructs(sources),
      example: (input: Parameters<typeof runner.example>[0]) => runner.example(input),
    });
    const keyAuthored = await contentRepository.keyAuthoredPublished(db);
    expect([...keyAuthored]).toEqual([item.id]);
    const report = await checkPublishedContent({ role: "author" }, spy(seen.trusted), await loadCurriculum({ db }), {
      sandbox: spy(seen.sandbox),
      keyAuthored,
    });
    expect(report.problems).toEqual([]);
    const solution = (item.secret as { solution: string }).solution;
    expect(seen.sandbox.some((code) => code.includes(solution))).toBe(true);
    expect(seen.trusted.some((code) => code.includes(solution))).toBe(false);
  }, 180_000);

  it("is not published when the draft is written again while its check runs", async () => {
    const { key } = await newKey();
    const item = firstOf("item");
    const saved = await saveDraft(key, draftOf(item), db);
    const slow = {
      ...runner,
      run: async (request: Parameters<typeof runner.run>[0]) => {
        const result = await runner.run(request);
        return result;
      },
      constructs: async (sources: readonly string[]) => {
        // The key rewrites its draft while the check is running.
        await saveDraft(key, draftOf(item, {}, { ...(item.secret as object), solution: "print('unchecked')" }), db);
        return runner.constructs(sources);
      },
      example: (input: Parameters<typeof runner.example>[0]) => runner.example(input),
    };
    const outcome = await checkDrafts(key, [saved], { db, runner: slow });
    expect(outcome).toMatchObject({ ok: true, published: null });
    expect((await listOwnDrafts(key, db))[0]?.state).toBe("changed");
  }, 180_000);

  it("does not roll back a newer published version", async () => {
    const { key } = await newKey();
    const item = firstOf("item");
    const old = await saveDraft(key, draftOf(item), db);
    const newer = await saveDraft(admin, draftOf(item, { title: { en: "Newer", it: "Più nuovo" } }), db);
    expect(newer.version).toBeGreaterThan(old.version);
    await checkDrafts(admin, [newer], { db, runner });
    await publishDrafts(admin, [newer], db);
    const outcome = await checkDrafts(key, [old], { db, runner });
    expect(outcome.published).toBeNull();
    expect((await loadCurriculum({ db })).getItem(item.id)?.title.en).toBe("Newer");
  }, 180_000);
});
