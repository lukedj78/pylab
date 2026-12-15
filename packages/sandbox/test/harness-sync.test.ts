import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { HARNESS_SOURCE, PYLAB_AI_SOURCE } from "../src/harness/source.ts";

const file = (name: string) => readFileSync(new URL(`../src/harness/${name}`, import.meta.url), "utf8");

it("embedded harness matches harness.py (run `pnpm gen:harness`)", () => {
  expect(HARNESS_SOURCE).toBe(file("harness.py"));
});

it("embedded pylab_ai matches pylab_ai.py (run `pnpm gen:harness`)", () => {
  expect(PYLAB_AI_SOURCE).toBe(file("pylab_ai.py"));
});
