import { describe, expect, it, vi } from "vitest";
import {
  AI_EXAM_FORMS,
  CONTENT_DATA,
  EXAM_FORMS,
  EXAM_ITEMS,
  ITEMS,
  MISTAKES,
  MODULES,
  OBJECTIVES,
  PLACEMENT_ITEMS,
} from "../scripts/content-under-test.ts";
import {
  AI_FIXTURE_ITEM,
  assembleItem,
  buildContent,
  ContentError,
  type ContentRow,
  type ContentSource,
  compareContent,
  contentRowsOf,
  createContentLoader,
  createCurriculum,
  type Item,
  PUBLIC_SCHEMAS,
  publicItemSchema,
  splitItem,
} from "../src/index.ts";

/** An item as it comes back from the database: visible tests first, then the hidden ones. */
function normalized(item: Item): Item {
  if (!("tests" in item)) return item;
  return { ...item, tests: [...item.tests.filter((t) => !t.hidden), ...item.tests.filter((t) => t.hidden)] };
}

/** Today's curriculum as database rows, the way the import (issue #207) writes them, in no particular order. */
function repositoryRows(): ContentRow[] {
  return contentRowsOf(CONTENT_DATA).reverse();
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

describe("the recorded responses of an AI exercise (#231)", () => {
  it("travel in the public part (the browser runs them) and come back whole", () => {
    const { public: shown, key } = splitItem(AI_FIXTURE_ITEM);
    expect(key).not.toHaveProperty("ai");
    expect(shown).toMatchObject({ ai: AI_FIXTURE_ITEM.ai });
    expect(assembleItem(shown, key)).toEqual(normalized(AI_FIXTURE_ITEM));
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
    expect(content.examForms).toEqual([...Object.values(EXAM_FORMS).flat(), ...AI_EXAM_FORMS]);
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

describe("the Curriculum lookups", () => {
  const curriculum = createCurriculum(buildContent(3, repositoryRows()));

  it("find every entry by id, in the order of the path", () => {
    expect(curriculum.release).toBe(3);
    expect(curriculum.getItem("ex-p1-01")?.kind).toBe("code_exercise");
    expect(curriculum.getLesson("p1-m1-project")?.id).toBe("p1-m1-project");
    expect(curriculum.getObjective("P1.BAS.1")?.band).toBe("P1");
    expect(curriculum.getExamItem(EXAM_ITEMS[0]?.id ?? "")).toBeDefined();
    expect(curriculum.getPlacementItem(PLACEMENT_ITEMS[0]?.id ?? "")).toBeDefined();
    expect(curriculum.getItem("nope")).toBeUndefined();
    expect(curriculum.pathSteps().map((step) => step.id)).toEqual(
      MODULES.flatMap((m) => [...m.lessons, m.project]).map((step) => step.id),
    );
    expect(curriculum.nextStep("p1-m1-l1")?.id).toBe("p1-m1-l2");
    expect(curriculum.nextStep(curriculum.pathSteps().at(-1)?.id ?? "")).toBeUndefined();
    expect(curriculum.examForm("P1", 2)?.version).toBe(2);
    expect(curriculum.examForm("P1", 4)).toBeUndefined();
    expect(curriculum.hasExam("P3")).toBe(true);
    // The real content gains the P4 and P5 exams (#2, #3); an exam exists exactly when a form names its band.
    for (const band of ["P4", "P5"] as const)
      expect(curriculum.hasExam(band)).toBe(CONTENT_DATA.examForms.some((form) => form.band === band));
  });

  it("note the version of each entry, for what an attempt or a submission stores", () => {
    expect(curriculum.versionOf("ex-p1-01")).toBe(1);
    expect(curriculum.formVersionOf({ band: "P1", version: 2 })).toBe(1);
    expect(curriculum.versionOf("nope")).toBeUndefined();
  });

  it("are built once per release", () => {
    const content = buildContent(1, repositoryRows());
    expect(createCurriculum(content)).toBe(createCurriculum(content));
  });
});

describe("the comparison of the database with the repository", () => {
  const data = CONTENT_DATA;
  const read = () => createCurriculum(buildContent(1, repositoryRows()));

  it("is equal after an import, entry by entry, hidden tests and right options included", () => {
    const result = compareContent(read(), data);
    expect(result.differences).toEqual([]);
    expect(result.equal).toBe(true);
    expect(result.counts.items).toEqual({ published: ITEMS.length, repository: ITEMS.length });
  });

  it("names an entry that differs, one that is missing and one that is extra", () => {
    const code = ITEMS.find((item) => item.kind === "code_exercise");
    if (code?.kind !== "code_exercise") throw new Error("fixture item missing");
    const changed = {
      ...data,
      items: data.items.map((item) => (item.id === code.id ? { ...code, solution: `${code.solution} ` } : item)),
      objectives: data.objectives.slice(1),
    };
    const result = compareContent(read(), changed);
    expect(result.equal).toBe(false);
    expect(result.differences).toContain(`items: ${code.id} differs`);
    expect(result.differences).toContain(`objectives: ${OBJECTIVES[0]?.id} is in the database, not in the repository`);
  });

  it("sees a changed right option", () => {
    const closed = ITEMS.find((item) => item.kind === "multiple_choice");
    if (closed?.kind !== "multiple_choice") throw new Error("fixture item missing");
    const answer = ((closed.answer + 1) % 4) as 0 | 1 | 2 | 3;
    const result = compareContent(read(), {
      ...data,
      items: data.items.map((item) => (item.id === closed.id ? { ...closed, answer } : item)),
    });
    expect(result.differences).toEqual([`items: ${closed.id} differs`]);
  });
});
