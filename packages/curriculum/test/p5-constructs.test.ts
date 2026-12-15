import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The P5 constructs that name a library class (`thread`, `lock`, `queue`, `executor`, `semaphore`) count only when the
 * class comes from threading, queue, concurrent.futures or asyncio: a class of the program's own called Queue or Lock
 * is not one (an exam program defines its own Queue). Both harnesses must agree: the curriculum's (reference
 * solutions) and the sandbox's (the learner's code, `requires`).
 */
const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));
const HARNESSES = [
  { name: "curriculum harness", directory: here("."), call: "constructs" },
  { name: "sandbox harness", directory: here("../../sandbox/src/harness"), call: "_constructs" },
] as const;

function constructsOf(harness: (typeof HARNESSES)[number], source: string): string[] {
  const script = [
    "import json, sys",
    `sys.path.insert(0, ${JSON.stringify(harness.directory)})`,
    "import harness",
    `print(json.dumps(sorted(harness.${harness.call}(sys.argv[1]) or [])))`,
  ].join("\n");
  return JSON.parse(execFileSync("python3", ["-I", "-c", script, source], { encoding: "utf8" })) as string[];
}

describe.each(HARNESSES)("library constructs in the $name", (harness) => {
  const found = (source: string) => constructsOf(harness, source);
  const library = ["thread", "lock", "queue", "executor", "semaphore"];

  it("ignores classes of the program's own with the same names", () => {
    const own =
      "class Queue:\n    pass\nclass Lock:\n    pass\nclass Thread:\n    pass\nq = Queue()\nLock()\nThread()\n";
    expect(found(own).filter((name) => library.includes(name))).toEqual([]);
  });

  it("counts a class imported by name, with or without an alias, and one reached through its module", () => {
    expect(found("from queue import Queue as Q\nq = Q()\n")).toContain("queue");
    expect(found("from threading import Thread, Lock\nThread()\nLock()\n")).toEqual(
      expect.arrayContaining(["thread", "lock"]),
    );
    expect(found("import threading as t\nt.Semaphore(2)\n")).toContain("semaphore");
    expect(found("import concurrent.futures\nconcurrent.futures.ThreadPoolExecutor(2)\n")).toContain("executor");
    expect(found("from concurrent import futures\nfutures.ThreadPoolExecutor(2)\n")).toContain("executor");
    expect(found("import asyncio\nasyncio.Semaphore(2)\n")).toContain("semaphore");
  });

  it("counts a subclass of Thread, a star import and an annotated __all__", () => {
    expect(found("import threading\nclass Worker(threading.Thread):\n    pass\n")).toContain("thread");
    expect(found("from threading import Thread\nclass Worker(Thread):\n    pass\n")).toContain("thread");
    expect(found("class Thread:\n    pass\nclass Worker(Thread):\n    pass\n")).not.toContain("thread");
    expect(found("from queue import *\nq = Queue()\n")).toContain("queue");
    expect(found('__all__: list[str] = ["a"]\n')).toContain("all_list");
  });

  it("still counts a class built with type(name, bases, namespace)", () => {
    expect(found('Point = type("Point", (), {})\n')).toContain("dynamic_class");
  });

  it("does not count a method of some other object", () => {
    expect(found("class Pool:\n    def Queue(self):\n        return 1\nPool().Queue()\n")).not.toContain("queue");
  });
});
