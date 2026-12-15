import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ITEMS, REAL_CONTENT } from "../scripts/content-under-test.ts";
import { fillTemplate, type ItemTest, normalizeOutput } from "../src/index.ts";

/** A rule of the real curriculum's exact shape: it holds on the real content only (PYLAB_CONTENT_FILE), not on the fake. */
const onReal = it.runIf(REAL_CONTENT);

/**
 * The performance items of band P5 (#169) are about speed without a clock: the reference solution must have a wide
 * margin, and the slow starting code must be right but too slow. No test of an item measures time. This file does the
 * measuring, on our side, once, when the bank changes:
 *
 * - the reference solution uses less than 1 second of CPU time on every test (CPU time, so a busy machine does not
 *   change the answer), and the sandbox allows 5;
 * - the slow program, the one the learner starts from, passes every visible test but does not finish a hidden big one
 *   in the 5 seconds the sandbox allows.
 */
const HARNESS = fileURLToPath(new URL("./harness.py", import.meta.url));
const LIMIT_MS = 5000;
const REFERENCE_CPU_SECONDS = 1;

interface Outcome {
  readonly stdout: string;
  readonly cpu: number | null;
  readonly timedOut: boolean;
  readonly failed: boolean;
}

/** Runs a program with the harness, the way the sandbox does, and reports its CPU time. Does not block the event loop. */
function execute(source: string, stdin: string | undefined): Promise<Outcome> {
  return new Promise((resolve) => {
    const child = spawn("python3", ["-I", HARNESS, "cpu", source], { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, LIMIT_MS);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(stdin ?? "");
    child.on("close", (code) => {
      clearTimeout(timer);
      const cpu = /cpu=([0-9.]+)\s*$/.exec(stderr);
      resolve({
        stdout: normalizeOutput(stdout),
        cpu: cpu ? Number(cpu[1]) : null,
        timedOut,
        failed: code !== 0,
      });
    });
  });
}

type CodeItem = Extract<(typeof ITEMS)[number], { tests: readonly ItemTest[] }>;

const performanceItems = ITEMS.filter(
  (item): item is CodeItem =>
    item.band === "P5" && item.objective.startsWith("P5.PRF") && item.runner === "server" && "tests" in item,
);

function reference(item: CodeItem): string {
  return item.kind === "complete_line" ? fillTemplate(item.template, item.solution) : item.solution;
}

function slow(item: CodeItem): string {
  if (item.kind === "complete_line") return fillTemplate(item.template, "pass");
  return item.kind === "fix_bug" ? item.code : item.starter;
}

const isHidden = (test: ItemTest) => test.hidden === true;

describe("the performance items of P5", () => {
  onReal("are the ones the lessons rely on", () => {
    expect(performanceItems.map((item) => item.id).sort()).toEqual([
      "bug-p5-12",
      "bug-p5-13",
      "ex-p5-12",
      "ex-p5-13",
      "ex-p5-14",
      "ex-p5-15",
      "ex-p5-24",
      "fill-p5-09",
    ]);
  });

  for (const item of performanceItems) {
    describe(item.id, () => {
      it.concurrent("the reference uses less than a second of CPU on every test", async () => {
        const outcomes = await Promise.all(item.tests.map((test) => execute(reference(item), test.stdin)));
        for (const [index, outcome] of outcomes.entries()) {
          const name = item.tests[index]?.name;
          expect(outcome.timedOut, `${name} timed out`).toBe(false);
          expect(outcome.cpu, `${name} reported no CPU time`).not.toBeNull();
          expect(outcome.cpu ?? 0, `${name} used too much CPU`).toBeLessThan(REFERENCE_CPU_SECONDS);
        }
      });

      it.concurrent("the slow code is right on the visible tests and cannot finish a hidden one", async () => {
        const visible = item.tests.filter((test) => !isHidden(test));
        const hidden = item.tests.filter(isHidden);
        const [visibleOutcomes, hiddenOutcomes] = await Promise.all([
          Promise.all(visible.map((test) => execute(slow(item), test.stdin))),
          Promise.all(hidden.map((test) => execute(slow(item), test.stdin))),
        ]);
        for (const [index, outcome] of visibleOutcomes.entries()) {
          const test = visible[index];
          expect(outcome.timedOut, `${test?.name} must finish`).toBe(false);
          expect(outcome.stdout, `${test?.name} must be right`).toBe(test?.stdout);
        }
        expect(
          hiddenOutcomes.some((outcome) => outcome.timedOut),
          "no hidden test is too big for the slow code",
        ).toBe(true);
      }, 30_000);
    });
  }
});
