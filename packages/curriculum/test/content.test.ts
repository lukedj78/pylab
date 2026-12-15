import { describe, expect, it, vi } from "vitest";
import {
  assembleItem,
  buildContent,
  ContentError,
  type ContentRow,
  type ContentSource,
  createContentLoader,
  EXAM_FORMS,
  EXAM_ITEMS,
  examFormId,
  ITEMS,
  type Item,
  MISTAKES,
  MODULES,
  OBJECTIVES,
  PLACEMENT_ITEMS,
  PUBLIC_SCHEMAS,
  publicItemSchema,
  splitItem,
} from "../src/index.ts";

/** An item as it comes back from the database: visible tests first, then the hidden ones. */
function normalized(item: Item): Item {
  if (!("tests" in item)) return item;
  return { ...item, tests: [...item.tests.filter((t) => !t.hidden), ...item.tests.filter((t) => t.hidden)] };
}

/** Today's curriculum as database rows, the way the import (issue #207) will write them. */
function repositoryRows(): ContentRow[] {
  const rows: ContentRow[] = [];
  const add = (row: Omit<ContentRow, "version" | "secret"> & { secret?: unknown }): void => {
    rows.push({ version: 1, secret: null, ...row });
  };
  for (const [position, o] of OBJECTIVES.entries()) {
    add({ id: o.id, type: "objective", band: o.band, position, public: o });
  }
  for (const [position, m] of MISTAKES.entries()) {
    add({ id: m.code, type: "mistake", band: null, position, public: m });
  }
  const banks = [
    ["item", ITEMS],
    ["exam_item", EXAM_ITEMS],
    ["placement_item", PLACEMENT_ITEMS],
  ] as const;
  for (const [type, bank] of banks) {
    bank.forEach((item, position) => {
      const { public: shown, key } = splitItem(item);
      add({ id: item.id, type, band: item.band, position, public: shown, secret: key });
    });
  }
  let step = 0;
  MODULES.forEach((module, position) => {
    const { lessons, project, ...rest } = module;
    add({
      id: module.id,
      type: "module",
      band: module.band,
      position,
      public: { ...rest, lessons: lessons.map((l) => l.id), project: project.id },
    });
    for (const lesson of [...lessons, project]) {
      add({ id: lesson.id, type: "lesson", band: module.band, position: step++, public: lesson });
    }
  });
  for (const [position, form] of Object.values(EXAM_FORMS).flat().entries()) {
    add({ id: examFormId(form), type: "exam_form", band: form.band, position, public: form });
  }
  // The database returns rows in no particular order.
  return rows.reverse();
}

describe("content schemas", () => {
  const every = [...ITEMS, ...EXAM_ITEMS, ...PLACEMENT_ITEMS];

  it("split every item of today's banks into a public part and a key, and put it back together", () => {
    for (const item of every) {
      const { public: shown, key } = splitItem(item);
      expect(assembleItem(shown, key)).toEqual(normalized(item));
    }
  });

  it("keep solutions, right options, rationales and hidden tests out of the public part", () => {
    for (const item of every) {
      const shown = JSON.parse(JSON.stringify(splitItem(item).public));
      for (const field of ["solution", "answer", "rationale", "hiddenTests"]) expect(shown).not.toHaveProperty(field);
      for (const test of shown.tests ?? []) expect(test).not.toHaveProperty("hidden");
      if ("tests" in item) expect(shown.tests).toHaveLength(item.tests.filter((t) => !t.hidden).length);
    }
  });

  const code = ITEMS.find((item) => item.kind === "code_exercise" && item.tests.some((t) => t.hidden));
  const closed = ITEMS.find((item) => item.kind === "multiple_choice");

  it.each([
    ["a reference solution", { solution: "print(1)" }],
    ["hidden tests", { hiddenTests: [] }],
    ["a right option", { answer: 0 }],
    ["a rationale", { rationale: { en: "x", it: "x" } }],
  ])("refuse a public item that carries %s", (_, extra) => {
    if (!code || !closed) throw new Error("fixture items missing");
    for (const item of [code, closed]) {
      const result = publicItemSchema.safeParse({ ...splitItem(item).public, ...extra });
      expect(result.success).toBe(false);
      expect(JSON.stringify(result.error?.issues)).toContain(Object.keys(extra)[0]);
    }
  });

  it("refuse a public item with a hidden test among its tests", () => {
    if (code?.kind !== "code_exercise") throw new Error("fixture item missing");
    const hidden = code.tests.find((t) => t.hidden);
    const shown = splitItem(code).public;
    expect(
      publicItemSchema.safeParse({ ...shown, tests: [...("tests" in shown ? shown.tests : []), hidden] }).success,
    ).toBe(false);
  });

  it("refuse a key that does not fit the item's kind", () => {
    if (!code || !closed) throw new Error("fixture items missing");
    expect(() => assembleItem(splitItem(code).public, splitItem(closed).key)).toThrow();
    expect(() => assembleItem(splitItem(closed).public, splitItem(code).key)).toThrow();
  });

  it("accept every lesson, module, objective, mistake and exam form of today's curriculum", () => {
    for (const row of repositoryRows()) {
      const result = PUBLIC_SCHEMAS[row.type].safeParse(row.public);
      expect(result.success, `${row.type} ${row.id}: ${result.error?.message}`).toBe(true);
    }
  });
});

describe("buildContent", () => {
  it("rebuilds today's curriculum from its rows, in path order", () => {
    const content = buildContent(7, repositoryRows());
    expect(content.release).toBe(7);
    expect(content.objectives).toEqual(OBJECTIVES);
    expect(content.mistakes).toEqual(MISTAKES);
    expect(content.modules).toEqual(MODULES.map((m) => ({ ...m })));
    expect(content.items).toEqual(ITEMS.map(normalized));
    expect(content.examItems).toEqual(EXAM_ITEMS.map(normalized));
    expect(content.placementItems).toEqual(PLACEMENT_ITEMS.map(normalized));
    expect(content.examForms).toEqual(Object.values(EXAM_FORMS).flat());
    expect(content.versions.get(ITEMS[0]?.id ?? "")).toBe(1);
  });

  it("names every problem: an item without its key, a broken reference, an id that does not match", () => {
    const rows = repositoryRows();
    const item = rows.find((r) => r.type === "item");
    const lesson = rows.find((r) => r.type === "lesson" && !String(r.id).endsWith("project"));
    const objective = rows.find((r) => r.type === "objective");
    if (!item || !lesson || !objective) throw new Error("fixture rows missing");
    const broken = rows.map((row) => {
      if (row === item) return { ...row, secret: null };
      if (row === lesson) return { ...row, public: { ...(row.public as object), practice: ["ex-p1-999"] } };
      if (row === objective) return { ...row, id: "P1.ZZZ.1" };
      return row;
    });
    try {
      buildContent(1, broken);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ContentError);
      const problems = (error as ContentError).problems.join("\n");
      expect(problems).toContain(`item ${item.id} v1: no secret part`);
      expect(problems).toContain(`lesson ${lesson.id}: no practice item ex-p1-999`);
      expect(problems).toContain(`objective P1.ZZZ.1 v1: the content says its id is ${objective.id}`);
    }
  });

  it("refuses a secret part on anything but an item, and the same id published twice", () => {
    const rows = repositoryRows();
    const objective = rows.find((r) => r.type === "objective");
    if (!objective) throw new Error("fixture rows missing");
    expect(() => buildContent(1, [...rows, { ...objective, version: 2 }])).toThrow(/published twice/);
    expect(() =>
      buildContent(
        1,
        rows.map((r) => (r === objective ? { ...r, secret: { solution: "x" } } : r)),
      ),
    ).toThrow(/only items have a secret part/);
  });
});

describe("createContentLoader", () => {
  function fakeSource(initial = 1) {
    let release: number | null = initial;
    let rows = repositoryRows();
    const source = {
      latestRelease: vi.fn(async () => release),
      loadPublished: vi.fn(async () => (release === null ? null : { release, entries: rows })),
    } satisfies ContentSource;
    return {
      source,
      publish(next: number, nextRows = rows) {
        release = next;
        rows = nextRows;
      },
    };
  }

  it("loads once per release and trusts its copy between checks", async () => {
    let clock = 0;
    const { source, publish } = fakeSource();
    const loader = createContentLoader(source, { checkEveryMs: 1000, now: () => clock });

    const first = await loader.get();
    expect(first.release).toBe(1);
    expect(source.latestRelease).toHaveBeenCalledTimes(1);
    expect(source.loadPublished).toHaveBeenCalledTimes(1);

    clock = 500;
    expect(await loader.get()).toBe(first);
    expect(source.latestRelease).toHaveBeenCalledTimes(1);

    clock = 1500; // same release: one cheap check, no reload
    expect(await loader.get()).toBe(first);
    expect(source.latestRelease).toHaveBeenCalledTimes(2);
    expect(source.loadPublished).toHaveBeenCalledTimes(1);

    publish(2);
    clock = 1600; // still trusted
    expect((await loader.get()).release).toBe(1);
    clock = 2600; // a new release: reloaded
    expect((await loader.get()).release).toBe(2);
    expect(source.loadPublished).toHaveBeenCalledTimes(2);
  });

  it("checks again at once after expire()", async () => {
    const { source, publish } = fakeSource();
    const loader = createContentLoader(source, { now: () => 0 });
    await loader.get();
    publish(2);
    loader.expire();
    expect((await loader.get()).release).toBe(2);
  });

  it("shares one refresh among concurrent requests", async () => {
    const { source } = fakeSource();
    const loader = createContentLoader(source);
    const [a, b, c] = await Promise.all([loader.get(), loader.get(), loader.get()]);
    expect(a).toBe(b);
    expect(b).toBe(c);
    expect(source.latestRelease).toHaveBeenCalledTimes(1);
    expect(source.loadPublished).toHaveBeenCalledTimes(1);
  });

  it("keeps serving the last good release when a new one is broken or the database fails, and says so", async () => {
    let clock = 0;
    const onError = vi.fn();
    const { source, publish } = fakeSource();
    const loader = createContentLoader(source, { checkEveryMs: 1000, now: () => clock, onError });
    const good = await loader.get();

    publish(
      2,
      repositoryRows().map((r) => (r.type === "item" ? { ...r, secret: null } : r)),
    );
    clock = 1000;
    expect(await loader.get()).toBe(good);
    expect(onError).toHaveBeenCalledWith(expect.any(ContentError));
    expect(source.loadPublished).toHaveBeenCalledTimes(2);

    clock = 2000; // the broken release is not loaded again
    expect(await loader.get()).toBe(good);
    expect(source.loadPublished).toHaveBeenCalledTimes(2);

    source.latestRelease.mockRejectedValueOnce(new Error("connection lost"));
    clock = 3000;
    expect(await loader.get()).toBe(good);
    expect(onError).toHaveBeenLastCalledWith(new Error("connection lost"));

    publish(3, repositoryRows()); // fixed in a newer release
    clock = 4000;
    expect((await loader.get()).release).toBe(3);
  });

  it("answers a failed first load with the same error for a while instead of loading again on every request", async () => {
    let clock = 0;
    const { source } = fakeSource();
    source.latestRelease.mockRejectedValueOnce(new Error("database down"));
    const loader = createContentLoader(source, { retryAfterMs: 1000, now: () => clock });
    await expect(loader.get()).rejects.toThrow("database down");
    clock = 500;
    await expect(loader.get()).rejects.toThrow("database down");
    expect(source.latestRelease).toHaveBeenCalledTimes(1);
    clock = 1000;
    expect((await loader.get()).release).toBe(1);
  });

  it("fails when nothing is published or the first release is broken", async () => {
    const empty = fakeSource();
    empty.publish(null as unknown as number);
    await expect(createContentLoader(empty.source).get()).rejects.toThrow(/nothing is published yet/);

    const broken = fakeSource();
    broken.publish(
      1,
      repositoryRows().map((r) => (r.type === "item" ? { ...r, secret: null } : r)),
    );
    await expect(createContentLoader(broken.source).get()).rejects.toBeInstanceOf(ContentError);
  });
});
