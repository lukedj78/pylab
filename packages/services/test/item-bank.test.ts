import type { RunResult, SandboxRunner } from "@pylab/sandbox";
import { createServerRunner, createTrustedRunner, localProcessClient } from "@pylab/sandbox/server";
import { describe, expect, it } from "vitest";
import {
  checkPublishedContent,
  listItemBank,
  NotAllowedError,
  referenceSolution,
  runItemReference,
} from "../src/index.ts";
import { fake } from "./support.ts";

const ITEMS = fake.items;

const python = createServerRunner({ client: localProcessClient() });
const author = { role: "author" };
const editor = { role: "editor" };

describe("the item bank list", () => {
  it("is open to admin, author and editor, and to nobody else", async () => {
    for (const role of ["admin", "author", "editor"])
      expect((await listItemBank({ role }, { curriculum: fake })).total).toBe(ITEMS.length);
    for (const role of [null, "user", "unknown"])
      await expect(listItemBank({ role }, { curriculum: fake })).rejects.toBeInstanceOf(NotAllowedError);
  });

  it("searches the id and both titles without case, and marks which items can run", async () => {
    const some = ITEMS.find((i) => i.kind === "code_exercise");
    if (!some) throw new Error("no code item");
    const byId = await listItemBank(editor, { search: some.id.toUpperCase(), curriculum: fake });
    expect(byId.rows.map((r) => r.id)).toContain(some.id);
    const byTitle = await listItemBank(editor, { search: some.title.it.toLowerCase(), curriculum: fake });
    expect(byTitle.rows.map((r) => r.id)).toContain(some.id);
    expect(await listItemBank(editor, { search: "no such item anywhere", curriculum: fake })).toMatchObject({
      rows: [],
      matching: 0,
    });
    const kinds = new Map((await listItemBank(editor, { curriculum: fake })).rows.map((r) => [r.kind, r.runnable]));
    expect(kinds.get("code_exercise")).toBe(true);
    expect(kinds.get("multiple_choice")).toBe(false);
  });

  it("filters by band, and lists the bands there are", async () => {
    const all = await listItemBank(editor, { curriculum: fake });
    const band = all.rows[0]?.band as string;
    const some = await listItemBank(editor, { band, curriculum: fake });
    expect(some.rows.length).toBeGreaterThan(0);
    expect(some.rows.every((r) => r.band === band)).toBe(true);
    expect(some.bands).toEqual(all.bands);
    expect((await listItemBank(editor, { band: "P9", curriculum: fake })).rows).toEqual([]);
  });

  it("gives the reference solution to authors only, for code items only", async () => {
    const code = ITEMS.find((i) => i.kind === "code_exercise");
    const choice = ITEMS.find((i) => i.kind === "multiple_choice");
    if (!code || !choice) throw new Error("fixture lacks items");
    expect(await referenceSolution(author, code.id, fake)).toEqual(expect.any(String));
    expect(await referenceSolution(author, choice.id, fake)).toBeNull();
    expect(await referenceSolution(author, "no-such-item", fake)).toBeNull();
    for (const role of ["editor", "user", null])
      await expect(referenceSolution({ role }, code.id, fake)).rejects.toBeInstanceOf(NotAllowedError);
  });

  it("lists nothing that carries a solution or a test", async () => {
    expect(JSON.stringify((await listItemBank(editor, { curriculum: fake })).rows)).not.toMatch(
      /solution|stdout|stdin|hidden/,
    );
  });
});

describe("the test console", () => {
  it("runs the reference solution of an item: every test green", async () => {
    const item = ITEMS.find((i) => i.kind === "code_exercise");
    if (!item) throw new Error("no code item");
    const report = await runItemReference(author, item.id, python, fake);
    expect(report).toMatchObject({ itemId: item.id, status: "ok", allPassed: true, error: null });
    expect(report?.tests.length).toBeGreaterThan(0);
    expect(report?.tests.every((t) => t.passed && t.expected === undefined)).toBe(true);
  });

  it("reports expected and received for a failing test, and the hidden flag", async () => {
    const item = ITEMS.find((i) => i.kind === "code_exercise" && i.tests.some((t) => t.hidden));
    if (!item) throw new Error("no item with a hidden test");
    const wrong: SandboxRunner = {
      kind: "local",
      async dispose() {},
      async run(request) {
        const result = await python.run({ ...request, code: "print('nope')" });
        return result as RunResult;
      },
    };
    const report = await runItemReference(author, item.id, wrong, fake);
    expect(report?.allPassed).toBe(false);
    const failed = report?.tests.find((t) => !t.passed);
    expect(failed?.received).toBe("nope");
    expect(failed?.expected).toBeTypeOf("string");
    expect(report?.tests.some((t) => t.hidden)).toBe(true);
  });

  it("is for authors only, and answers nothing for an item that has no tests", async () => {
    const item = ITEMS.find((i) => i.kind === "code_exercise");
    const choice = ITEMS.find((i) => i.kind === "multiple_choice");
    if (!item || !choice) throw new Error("items");
    await expect(runItemReference(editor, item.id, python, fake)).rejects.toBeInstanceOf(NotAllowedError);
    await expect(runItemReference({ role: null }, item.id, python, fake)).rejects.toBeInstanceOf(NotAllowedError);
    expect(await runItemReference({ role: "admin" }, choice.id, python, fake)).toBeNull();
    expect(await runItemReference(author, "no-such-item", python, fake)).toBeNull();
  });
});

describe("check everything (#7)", () => {
  const trusted = createTrustedRunner({ client: localProcessClient() });

  it("checks the published release, every bank and every lesson, on the trusted runner", async () => {
    const report = await checkPublishedContent(author, trusted, fake);
    expect(report).toMatchObject({ ok: true, problems: [], release: fake.release });
    expect(report.runs).toBeGreaterThan(fake.items.length);
  });

  it("is for authors and admins only", async () => {
    await expect(checkPublishedContent(editor, trusted, fake)).rejects.toBeInstanceOf(NotAllowedError);
    await expect(checkPublishedContent({ role: null }, trusted, fake)).rejects.toBeInstanceOf(NotAllowedError);
  });
});
