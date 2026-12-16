import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { ContentError } from "@pylab/curriculum";
import { fakeContent } from "@pylab/curriculum/testing";
import { contentCheckRepository, type Db, lessonProgressRepository, profileRepository, schema } from "@pylab/db";
import { createServerRunner, createTrustedRunner, localProcessClient } from "@pylab/sandbox/server";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { compareWithDatabase, exportFromDatabase, importContent } from "../src/content-import.ts";
import {
  answerExam,
  answerPlacement,
  expireCurriculum,
  getExamView,
  getLessonView,
  getPlacementView,
  getReviewSession,
  getTodayOverview,
  listItemBank,
  loadCurriculum,
  startExam,
  startPlacement,
} from "../src/index.ts";
import { fake } from "./support.ts";

const anna = { userId: "user-a" };

/** An empty migrated database. Returns the owner handle and the application-role handle on the same connection. */
async function emptyDatabase() {
  const pg = new PGlite();
  const owner = drizzle({ client: pg, schema });
  await migrate(owner, { migrationsFolder: fileURLToPath(new URL("../../db/migrations", import.meta.url)) });
  await pg.exec(`insert into "user" (id, name, email, email_verified) values ('user-a', 'Anna', 'anna@a.test', true)`);
  return { pg, db: owner as unknown as Db };
}

describe("the import of a content file (#207, #210)", () => {
  it("imports a content file as release 1, the database then equals it item by item, and exports back the same", async () => {
    const { db } = await emptyDatabase();
    // What content:import reads: the content as a JSON file.
    const data = JSON.parse(JSON.stringify(fakeContent()));
    const outcome = await importContent(db, data, { publishedBy: "test" });
    expect(outcome).toMatchObject({ action: "imported", release: 1 });
    const comparison = await compareWithDatabase(db, data);
    expect(comparison.differences).toEqual([]);
    expect(comparison.equal).toBe(true);
    expect(comparison.release).toBe(1);
    const items = Object.entries(comparison.counts).find(([name]) => /item/i.test(name))?.[1];
    expect(items?.published).toBe(items?.repository);
    expect(items?.published).toBeGreaterThan(0);
    // Again with the same content: nothing is written, no second release.
    expect(await importContent(db, data)).toEqual({ action: "up_to_date", release: 1 });
    // The export of the published release imports as "up to date" and compares equal: a lossless round trip.
    const exported = await exportFromDatabase(db);
    expect(exported?.release).toBe(1);
    const reread = JSON.parse(JSON.stringify(exported?.data));
    expect((await compareWithDatabase(db, reread)).equal).toBe(true);
    expect(await importContent(db, reread)).toEqual({ action: "up_to_date", release: 1 });
  }, 120_000);

  it("exports nothing before the first import", async () => {
    const { db } = await emptyDatabase();
    expect(await exportFromDatabase(db)).toBeNull();
  });

  it("reports a difference, in either direction, and does not write it without the flag", async () => {
    const { db } = await emptyDatabase();
    const data = fakeContent();
    await importContent(db, data);
    const [first, ...rest] = data.items;
    if (!first) throw new Error("no item");
    const edited = { ...data, items: [{ ...first, title: { en: "Changed", it: "Cambiato" } }, ...rest] };
    const comparison = await compareWithDatabase(db, edited);
    expect(comparison.equal).toBe(false);
    expect(comparison.differences.join("\n")).toContain(first.id);
    expect(await importContent(db, edited)).toMatchObject({ action: "differs", release: 1, changed: [first.id] });
    expect(await importContent(db, edited, { dryRun: true })).toMatchObject({ action: "dry_run", changed: [first.id] });
    expect((await compareWithDatabase(db, data)).equal).toBe(true);
  });

  it("refuses, writing nothing, a publish whose content fails a check (#7)", async () => {
    const { db } = await emptyDatabase();
    const check = createTrustedRunner({ client: localProcessClient() });
    const data = fakeContent();
    const exercise = data.items.find((item) => item.kind === "code_exercise");
    if (!exercise) throw new Error("no code exercise");
    const broken = {
      ...data,
      items: data.items.map((item) => (item.id === exercise.id ? { ...item, solution: "print('wrong')\n" } : item)),
    };
    // Release 1: everything is checked.
    const refused = await importContent(db, broken, { check });
    expect(refused).toMatchObject({ action: "refused", release: null });
    expect(refused.action === "refused" && refused.problems).toContainEqual(
      expect.objectContaining({ id: exercise.id, check: "reference_passes" }),
    );
    expect(await exportFromDatabase(db)).toBeNull();
    // A refused publish keeps no outcome: nothing was published.
    expect(await contentCheckRepository.latest(db)).toBeNull();
    // The good content passes the checks and is published; the broken change to it is refused, even with the flag.
    expect(await importContent(db, data, { check })).toMatchObject({ action: "imported", release: 1 });
    expect(await contentCheckRepository.latestFull(db)).toMatchObject({
      release: 1,
      source: "publish",
      scope: "full",
      ok: true,
      problems: [],
    });
    expect(await importContent(db, broken, { check, republish: true })).toMatchObject({
      action: "refused",
      release: 1,
    });
    expect(await importContent(db, broken, { check, dryRun: true })).toMatchObject({ action: "refused" });
    expect((await compareWithDatabase(db, data)).equal).toBe(true);
  }, 120_000);

  it("republishes only what changed as a new version of a new release", async () => {
    const { db } = await emptyDatabase();
    const data = fakeContent();
    await importContent(db, data);
    const [first, ...rest] = data.items;
    if (!first) throw new Error("no item");
    const edited = { ...data, items: [{ ...first, title: { en: "Changed", it: "Cambiato" } }, ...rest] };
    expect(await importContent(db, edited, { republish: true, publishedBy: "luca" })).toMatchObject({
      action: "republished",
      release: 2,
      entries: 1,
    });
    expect((await compareWithDatabase(db, edited)).equal).toBe(true);
    expect(await importContent(db, edited)).toEqual({ action: "up_to_date", release: 2 });
    const curriculum = await loadCurriculum({ db });
    expect(curriculum.release).toBe(2);
    expect(curriculum.versionOf(first.id)).toBe(2);
    expect(curriculum.versionOf(rest[0]?.id ?? "")).toBe(1);
  });

  it("refuses a republish that would leave an entry orphaned, and writes nothing", async () => {
    const { db, pg } = await emptyDatabase();
    const data = fakeContent();
    await importContent(db, data);
    const [first, ...others] = data.modules;
    const lessons = first?.lessons ?? [];
    if (!first || lessons.length < 2) throw new Error("the fake needs a module with two lessons");
    // The repository drops the module's last lesson: its entry would stay published, in no module.
    const edited = { ...data, modules: [{ ...first, lessons: lessons.slice(0, -1) }, ...others] };
    await expect(importContent(db, edited, { republish: true })).rejects.toBeInstanceOf(ContentError);
    await expect(importContent(db, edited, { dryRun: true })).rejects.toBeInstanceOf(ContentError);
    const { rows } = await pg.query("select count(*)::int as n from content_releases");
    expect(rows).toEqual([{ n: 1 }]);
  });

  it("refuses content that does not validate, before writing anything", async () => {
    const { db, pg } = await emptyDatabase();
    const data = fakeContent();
    const [first, ...rest] = data.items;
    if (!first) throw new Error("no item");
    const broken = { ...data, items: [{ ...first, objective: "P1.ZZZ.9" }, ...rest] };
    await expect(importContent(db, broken)).rejects.toBeInstanceOf(ContentError);
    const { rows } = await pg.query("select count(*)::int as n from content_entries");
    expect(rows).toEqual([{ n: 0 }]);
  });

  it("is read by the application role, which gets the keys through the server door only", async () => {
    const { db, pg } = await emptyDatabase();
    await importContent(db, fakeContent());
    await pg.exec("set role app_rls");
    expireCurriculum(db);
    const curriculum = await loadCurriculum({ db });
    expect(curriculum.items).toHaveLength(fake.items.length);
    const exercise = curriculum.items.find((item) => item.kind === "code_exercise");
    expect(exercise && "solution" in exercise && exercise.solution.length > 0).toBe(true);
    await expect(pg.query("select * from content_keys")).rejects.toThrow();
  });
});

/** Every string leaf of a JSON value. */
function leaves(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (typeof value === "string") into.add(value);
  else if (Array.isArray(value)) for (const entry of value) leaves(entry, into);
  else if (value && typeof value === "object") for (const entry of Object.values(value)) leaves(entry, into);
  return into;
}

describe("what a page carries (#207)", () => {
  it("nothing from content_keys reaches the learner: lessons, exam, placement, review, Today, the item bank", async () => {
    const { db, pg } = await emptyDatabase();
    await importContent(db, fakeContent());
    // What is secret: every string of the secret part that the public part does not also carry.
    const { rows: entries } = await pg.query<{ public: unknown; secret: unknown }>(
      `select e.public, k.secret from content_entries e join content_keys k on k.entry_id = e.id and k.version = e.version`,
    );
    const open = new Set<string>();
    for (const entry of entries) leaves(entry.public, open);
    const secrets = new Set<string>();
    for (const entry of entries)
      for (const text of leaves(entry.secret)) if (text.length >= 6 && !open.has(text)) secrets.add(text);
    expect(secrets.size).toBeGreaterThan(50);
    await pg.exec("set role app_rls");

    await profileRepository.upsert(db, anna.userId, { overallBand: "P1", currentPath: "P1_P2" });
    const pages: unknown[] = [];
    // Every lesson and project, as the page serves it.
    for (const module of fake.modules) {
      for (const step of [...module.lessons, module.project]) pages.push(await getLessonView(anna, step.id, { db }));
    }
    // The items of the exam, one by one, wrong answers to move on (the exam opens once every step is done).
    for (const step of fake.pathSteps()) await lessonProgressRepository.advance(db, anna.userId, step.id, 1, true);
    const runner = createServerRunner({ client: localProcessClient() });
    const options = { db, runner, log: { error: () => {}, warn: () => {} } };
    const { attemptId } = await startExam(anna, { db, seed: 0 });
    for (;;) {
      const view = await getExamView(anna, { db });
      pages.push(view);
      if (view.kind !== "item") break;
      const closed = view.item.kind === "predict_output" || view.item.kind === "multiple_choice";
      const answer = closed
        ? { attemptId, itemId: view.item.id, kind: "choice" as const, choice: 0 }
        : { attemptId, itemId: view.item.id, kind: "code" as const, code: "" };
      if ((await answerExam(anna, answer, options)).done) break;
    }
    // The placement test, every item.
    await startPlacement(anna, { db });
    for (let count = 0; count < 80; count += 1) {
      const view = await getPlacementView(anna, { db });
      pages.push(view);
      if (view.kind !== "item") break;
      const { done } = await answerPlacement(
        anna,
        { attemptId: (await startPlacement(anna, { db })).attemptId, itemId: view.item.id, kind: "skip" },
        options,
      );
      if (done) break;
    }
    pages.push(await getReviewSession(anna, { db, now: new Date("2027-01-10T10:00:00Z") }));
    pages.push(await getTodayOverview(anna, { db }));
    pages.push((await listItemBank({ role: "admin" }, { curriculum: await loadCurriculum({ db }) })).rows);

    const sent = JSON.stringify(pages);
    expect(sent.length).toBeGreaterThan(5_000);
    const leaked = [...secrets].filter((text) => sent.includes(JSON.stringify(text).slice(1, -1)));
    expect(leaked).toEqual([]);
    expect(sent).not.toMatch(/"solution"|"rationale"|"hiddenTests":\[|"answer":/);
  }, 180_000);
});
