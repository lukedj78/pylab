import { describe, expect, it } from "vitest";
import { ITEMS, MODULES } from "../scripts/content-under-test.ts";
import { fillTemplate, type Item, type Runner } from "../src/index.ts";
import { serverModulesOf } from "./python.ts";

/**
 * Pyodide runs neither `asyncio.run` nor threads (#163), so practice code that imports `asyncio`, `threading` or
 * `concurrent.futures` must declare `runner: "server"`: "Check" and "Run" then go to the server sandbox.
 */

/** Every program an item shows or expects. */
function programsOf(item: Item): string[] {
  switch (item.kind) {
    case "multiple_choice":
      return item.code ? [item.code] : [];
    case "predict_output":
      return [item.code];
    case "complete_line":
      return [fillTemplate(item.template, item.solution)];
    case "code_exercise":
      return [item.starter, item.solution];
    case "fix_bug":
      return [item.code, item.solution];
  }
}

describe("the server-module scan", () => {
  it("finds every way of importing a server-only module", () => {
    expect(
      serverModulesOf([
        "import asyncio\nasyncio.run(main())",
        "from concurrent.futures import ThreadPoolExecutor",
        "import threading as t",
        "import asyncio.queues",
        "from asyncio import Queue, gather",
        "import json, threading",
        "m = __import__('asyncio')",
      ]),
    ).toEqual([
      ["asyncio"],
      ["concurrent.futures"],
      ["threading"],
      ["asyncio"],
      ["asyncio"],
      ["threading"],
      ["asyncio"],
    ]);
  });

  it("ignores other modules, names in strings and programs that do not parse", () => {
    expect(
      serverModulesOf(["import json\nprint('asyncio')", "from concurrent import interpreters", "def f(:\n  pass"]),
    ).toEqual([[], [], null]);
  });
});

type Program = { where: string; source: string; runner: Runner | undefined };

/** Every program in practice: the items' code and the lesson examples, with the runner each declares. */
function practicePrograms(
  items: readonly Item[],
  examples: readonly { where: string; code: string; runner?: Runner }[],
) {
  return [
    ...items.flatMap((item) => programsOf(item).map((source) => ({ where: item.id, source, runner: item.runner }))),
    ...examples.map((example) => ({ where: example.where, source: example.code, runner: example.runner })),
  ];
}

/** The programs that import a server-only module without declaring `runner: "server"`. */
function undeclared(programs: readonly Program[]): string[] {
  const found = serverModulesOf(programs.map((program) => program.source));
  return programs.flatMap((program, index) =>
    (found[index] ?? []).length > 0 && program.runner !== "server" ? [program.where] : [],
  );
}

describe("code that needs the server declares it", () => {
  it("flags an item or an example that imports asyncio, threading or concurrent.futures without the server runner", () => {
    const base = {
      kind: "code_exercise",
      band: "P4",
      objective: "P4.ASY.1",
      title: { en: "t", it: "t" },
      prompt: { en: "p", it: "p" },
      starter: "",
      tests: [],
    } as const;
    const asyncSolution = "import asyncio\nasync def main():\n    print(1)\nasyncio.run(main())";
    const programs = practicePrograms(
      [
        { ...base, id: "ex-p4-901", solution: asyncSolution },
        { ...base, id: "ex-p4-902", solution: asyncSolution, runner: "server" },
        { ...base, id: "ex-p4-903", solution: "print(1)" },
      ],
      [
        { where: "p4-m9-l1 example", code: "import threading" },
        { where: "p4-m9-l2 example", code: "import threading", runner: "server" },
      ],
    );
    expect(undeclared(programs)).toEqual(["ex-p4-901", "p4-m9-l1 example"]);
  });

  it("holds for every practice item and every lesson example", () => {
    const examples = MODULES.flatMap((module) =>
      module.lessons.map((lesson) => ({ where: `${lesson.id} example`, ...lesson.discover.example })),
    );
    expect(undeclared(practicePrograms(ITEMS, examples))).toEqual([]);
  });
});
