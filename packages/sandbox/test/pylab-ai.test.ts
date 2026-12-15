import { readFileSync } from "node:fs";
import { AI_SIMULATED_MODEL, AI_SIMULATED_PRICES } from "@pylab/contracts";
import { expect, it } from "vitest";
import { sandboxCreateParams } from "../src/server/runner.ts";
import { DEFAULT_LIMITS } from "../src/types.ts";

const source = readFileSync(new URL("../src/harness/pylab_ai.py", import.meta.url), "utf8");

it("pylab_ai uses the standard library only, and nothing that can reach the network", () => {
  const imports = [...source.matchAll(/^(?:import|from)\s+([\w.]+)/gm)].map((m) => m[1]);
  expect(new Set(imports)).toEqual(new Set(["inspect", "json", "math"]));
  expect(source).not.toMatch(/__import__|importlib/);
});

it("pylab_ai's model name and price table are the contract's", () => {
  expect(source).toContain(`MODEL = "${AI_SIMULATED_MODEL}"`);
  expect(source).toContain(
    `PRICES = {MODEL: (${AI_SIMULATED_PRICES.inputPerMTokUsd.toFixed(1)}, ${AI_SIMULATED_PRICES.outputPerMTokUsd.toFixed(1)})}`,
  );
});

it("the server sandbox that runs AI exercises keeps its network closed", () => {
  expect(sandboxCreateParams(DEFAULT_LIMITS).networkPolicy).toBe("deny-all");
});
