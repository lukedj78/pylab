import { buildContent, type ContentData, contentRowsOf, createCurriculum, type Item } from "@pylab/curriculum";
import { fakeContent } from "@pylab/curriculum/testing";
import { createTrustedRunner, localProcessClient } from "@pylab/sandbox/server";
import { describe, expect, it } from "vitest";
import { checkContent } from "../src/content-check.ts";

const runner = createTrustedRunner({ client: localProcessClient() });

const curriculumOf = (data: ContentData) => createCurriculum(buildContent(1, contentRowsOf(data)));

/** The fake content with one item replaced. */
function withItem(id: string, change: (item: Item) => Item): ContentData {
  const data = structuredClone(fakeContent());
  return { ...data, items: data.items.map((item) => (item.id === id ? change(item) : item)) };
}

const firstOf = <K extends Item["kind"]>(kind: K) => {
  const item = fakeContent().items.find((candidate) => candidate.kind === kind);
  if (!item) throw new Error(`the fake curriculum has no ${kind}`);
  return item as Extract<Item, { kind: K }>;
};

describe("checkContent on the fake curriculum", () => {
  it("passes the content CI checks", async () => {
    const report = await checkContent(curriculumOf(fakeContent()), runner);
    expect(report.problems).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.runs).toBeGreaterThan(0);
    expect(report.scanned).toBeGreaterThan(0);
  });

  it("names a reference solution that fails, by id and status only", async () => {
    const item = firstOf("code_exercise");
    const report = await checkContent(
      curriculumOf(withItem(item.id, (it) => ({ ...it, solution: "print('nope')\n" }) as Item)),
      runner,
      { only: new Set([item.id]) },
    );
    expect(report.ok).toBe(false);
    expect(report.problems).toContainEqual({
      id: item.id,
      check: "reference_passes",
      detail: expect.stringMatching(/^wrong output, \d+\/\d+ tests pass$/),
    });
    expect(JSON.stringify(report)).not.toContain("nope");
  });

  it("finds a starter that already passes, and a reference that raises", async () => {
    const item = firstOf("code_exercise");
    const report = await checkContent(
      curriculumOf(
        withItem(item.id, (it) => ({ ...it, starter: (it as typeof item).solution, solution: "1/0\n" }) as Item),
      ),
      runner,
      { only: new Set([item.id]) },
    );
    const checks = report.problems.map((problem) => [problem.check, problem.detail]);
    expect(checks).toContainEqual(["start_fails", "the starting code passes"]);
    expect(checks).toContainEqual(["reference_passes", expect.stringContaining("error (ZeroDivisionError)")]);
  });

  it("finds a wrong key of a predicted output", async () => {
    const item = firstOf("predict_output");
    const report = await checkContent(
      curriculumOf(
        withItem(item.id, (it) => ({ ...it, answer: (((it as typeof item).answer + 1) % 4) as 0 | 1 | 2 | 3 }) as Item),
      ),
      runner,
      { only: new Set([item.id]) },
    );
    expect(report.problems).toEqual([
      { id: item.id, check: "predicted_output", detail: "the key is not what the program prints" },
    ]);
  });

  it("finds a fix_bug that rewrites the program", async () => {
    const item = firstOf("fix_bug");
    const report = await checkContent(
      curriculumOf(
        withItem(item.id, (it) => ({ ...it, code: "a = 1\nb = 2\nc = 3\nd = 4\ne = 5\nprint(a)\n" }) as Item),
      ),
      runner,
      { only: new Set([item.id]) },
    );
    expect(report.problems.map((problem) => problem.check)).toContain("small_fix");
  });

  it("finds a construct used before its lesson", async () => {
    const item = firstOf("code_exercise");
    const report = await checkContent(
      curriculumOf(
        withItem(
          item.id,
          (it) =>
            ({ ...it, solution: `${(it as typeof item).solution}\nsquares = [n * n for n in range(3)]\n` }) as Item,
        ),
      ),
      runner,
      { only: new Set([item.id]) },
    );
    expect(report.problems).toContainEqual({
      id: `${item.id} solution`,
      check: "linear_path",
      detail: expect.stringContaining("list_comp"),
    });
  });

  it("finds a lesson example that prints something else", async () => {
    const data = structuredClone(fakeContent());
    const lesson = data.modules[0]?.lessons[0];
    if (!lesson) throw new Error("the fake curriculum has no lesson");
    (lesson.discover.example as { stdout: string }).stdout = "not what it prints";
    const report = await checkContent(curriculumOf(data), runner, { only: new Set([lesson.id]) });
    expect(report.problems).toEqual([
      { id: `${lesson.id} example`, check: "lesson_example", detail: "prints something else" },
    ]);
  });

  it("counts a runner failure as a problem of the item, not an error of the check", async () => {
    const item = firstOf("code_exercise");
    const report = await checkContent(
      curriculumOf(fakeContent()),
      {
        run: async () => {
          throw new TypeError("boom");
        },
        constructs: (sources) => runner.constructs(sources),
        example: (input) => runner.example(input),
      },
      { only: new Set([item.id]) },
    );
    expect(report.problems).toContainEqual({ id: item.id, check: "reference_passes", detail: "crashed (TypeError)" });
  });

  it("compares a lesson example's error with the traceback's last line as Python prints it", async () => {
    const data = structuredClone(fakeContent());
    const lesson = data.modules[0]?.lessons[0];
    if (!lesson) throw new Error("the fake curriculum has no lesson");
    const example = lesson.discover.example as { code: string; stdout: string; error?: string };
    const only = { only: new Set([lesson.id]) };
    // Python 3.10+ adds a suggestion to the traceback that str(exception) does not have.
    example.code = "name = 'Ada'\nprint('hi')\nprint(nme)\n";
    example.stdout = "hi";
    example.error = "NameError: name 'nme' is not defined. Did you mean: 'name'?";
    expect((await checkContent(curriculumOf(data), runner, only)).problems).toEqual([]);
    example.error = "NameError: name 'nme' is not defined";
    expect((await checkContent(curriculumOf(data), runner, only)).problems).toEqual([
      { id: `${lesson.id} example`, check: "lesson_example", detail: "raises NameError" },
    ]);
    // A program that does not compile.
    example.code = "print('hi'\n";
    example.stdout = "";
    example.error = "SyntaxError: '(' was never closed";
    expect((await checkContent(curriculumOf(data), runner, only)).problems).toEqual([]);
  });

  it("finds a construct introduced by two lessons", async () => {
    const data = structuredClone(fakeContent());
    const [first, second] = data.modules[0]?.lessons ?? [];
    if (!first || !second) throw new Error("the fake curriculum has fewer than two lessons");
    const construct = first.introduces[0];
    (second as unknown as { introduces: string[] }).introduces = [...second.introduces, construct as string];
    const report = await checkContent(curriculumOf(data), runner, { only: new Set() });
    expect(report.problems).toContainEqual({
      id: second.id,
      check: "linear_path",
      detail: `introduces ${construct} again`,
    });
  });

  it("checks the whole path even when it runs the programs of a few entries only", async () => {
    const item = firstOf("code_exercise");
    const other = fakeContent().items.find(
      (candidate) => candidate.kind === "code_exercise" && candidate.id !== item.id,
    );
    if (!other) throw new Error("the fake curriculum has one code exercise");
    const report = await checkContent(
      curriculumOf(
        withItem(
          other.id,
          (it) => ({ ...it, solution: `${(it as typeof item).solution}\nx = {n for n in range(2)}\n` }) as Item,
        ),
      ),
      runner,
      { only: new Set([item.id]) },
    );
    expect(report.problems).toContainEqual({
      id: `${other.id} solution`,
      check: "linear_path",
      detail: expect.stringContaining("set_comp"),
    });
    expect(report.problems.filter((problem) => problem.check === "reference_passes")).toEqual([]);
  });

  it("does not check a lesson's multiple-choice code along the path, as CI never did", async () => {
    const item = firstOf("multiple_choice");
    const report = await checkContent(
      curriculumOf(withItem(item.id, (it) => ({ ...it, code: "squares = [n * n for n in range(3)]\n" }) as Item)),
      runner,
      { only: new Set([item.id]) },
    );
    expect(report.problems).toEqual([]);
  });

  it("runs every program even with a concurrency that is not a number", async () => {
    const item = firstOf("code_exercise");
    let calls = 0;
    const report = await checkContent(
      curriculumOf(fakeContent()),
      {
        run: (request) => {
          calls++;
          return runner.run(request);
        },
        constructs: (sources) => runner.constructs(sources),
        example: (input) => runner.example(input),
      },
      { only: new Set([item.id]), concurrency: Number.NaN },
    );
    expect(calls).toBe(2);
    expect(report.ok).toBe(true);
  });
});
