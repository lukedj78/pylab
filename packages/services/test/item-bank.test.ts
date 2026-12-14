import { ITEMS } from "@pylab/curriculum";
import type { RunResult, SandboxRunner } from "@pylab/sandbox";
import { createServerRunner, localProcessClient } from "@pylab/sandbox/server";
import { describe, expect, it } from "vitest";
import { listItemBank, NotAllowedError, runItemReference } from "../src/index.ts";

const python = createServerRunner({ client: localProcessClient() });
const author = { role: "author" };
const editor = { role: "editor" };

describe("the item bank list", () => {
  it("is open to admin, author and editor, and to nobody else", () => {
    for (const role of ["admin", "author", "editor"]) expect(listItemBank({ role }).total).toBe(ITEMS.length);
    for (const role of [null, "user", "unknown"]) expect(() => listItemBank({ role })).toThrow(NotAllowedError);
  });

  it("searches the id and both titles without case, and marks which items can run", () => {
    const some = ITEMS.find((i) => i.kind === "code_exercise");
    if (!some) throw new Error("no code item");
    const byId = listItemBank(editor, { search: some.id.toUpperCase() });
    expect(byId.rows.map((r) => r.id)).toContain(some.id);
    expect(listItemBank(editor, { search: some.title.it.toLowerCase() }).rows.map((r) => r.id)).toContain(some.id);
    expect(listItemBank(editor, { search: "no such item anywhere" })).toMatchObject({ rows: [], matching: 0 });
    const kinds = new Map(listItemBank(editor).rows.map((r) => [r.kind, r.runnable]));
    expect(kinds.get("code_exercise")).toBe(true);
    expect(kinds.get("multiple_choice")).toBe(false);
  });

  it("lists nothing that carries a solution or a test", () => {
    expect(JSON.stringify(listItemBank(editor).rows)).not.toMatch(/solution|stdout|stdin|hidden/);
  });
});

describe("the test console", () => {
  it("runs the reference solution of an item: every test green", async () => {
    const item = ITEMS.find((i) => i.kind === "code_exercise");
    if (!item) throw new Error("no code item");
    const report = await runItemReference(author, item.id, python);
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
    const report = await runItemReference(author, item.id, wrong);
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
    await expect(runItemReference(editor, item.id, python)).rejects.toBeInstanceOf(NotAllowedError);
    await expect(runItemReference({ role: null }, item.id, python)).rejects.toBeInstanceOf(NotAllowedError);
    expect(await runItemReference({ role: "admin" }, choice.id, python)).toBeNull();
    expect(await runItemReference(author, "no-such-item", python)).toBeNull();
  });
});
