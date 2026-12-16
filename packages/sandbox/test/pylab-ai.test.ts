import { readFileSync } from "node:fs";
import { AI_SIMULATED_MODEL, AI_SIMULATED_PRICES } from "@pylab/contracts";
import { expect, it } from "vitest";
import { gatewayHost, sandboxCreateParams } from "../src/server/runner.ts";
import { vercelNetworkPolicy } from "../src/server/vercel-client.ts";
import { DEFAULT_LIMITS } from "../src/types.ts";

const source = readFileSync(new URL("../src/harness/pylab_ai.py", import.meta.url), "utf8");

it("pylab_ai uses the standard library only, and reaches the network only for the final project's endpoint", () => {
  const imports = [...source.matchAll(/^(?:import|from)\s+([\w.]+)/gm)].map((m) => m[1]);
  expect(new Set(imports)).toEqual(new Set(["inspect", "json", "math"]));
  // The only network code: urllib, imported inside the real model's call (#20), which the harness enables alone.
  const nested = [...source.matchAll(/^[ \t]+(?:import|from)[ \t]+([\w.]+)/gm)]
    .map((m) => m[1])
    .filter((name) => name !== "pylab_ai");
  expect(new Set(nested)).toEqual(new Set(["urllib.error", "urllib.request"]));
  expect(source.indexOf("import urllib.request")).toBeGreaterThan(source.indexOf("def _complete_live("));
  expect(source).not.toMatch(/__import__|importlib|socket/);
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

it("the AI final project's sandbox reaches PyLab's endpoint and no other host (#20)", () => {
  const params = sandboxCreateParams(DEFAULT_LIMITS, {
    aiGateway: { url: "https://pylab.example.dev/api/ai-project/complete", token: "t" },
    waitMs: 1_000,
  });
  expect(params.networkPolicy).toEqual({ allowHost: "pylab.example.dev" });
  expect(vercelNetworkPolicy(params.networkPolicy)).toEqual({ allow: ["pylab.example.dev"] });
  expect(vercelNetworkPolicy("deny-all")).toBe("deny-all");
  // Never plain http to a remote host, never a URL that carries more than a host and a path.
  expect(() =>
    sandboxCreateParams(DEFAULT_LIMITS, { aiGateway: { url: "http://pylab.example.dev/x", token: "t" } }),
  ).toThrow();
  expect(() =>
    sandboxCreateParams(DEFAULT_LIMITS, { aiGateway: { url: "https://u:p@pylab.example.dev/x", token: "t" } }),
  ).toThrow();
  expect(gatewayHost("http://127.0.0.1:3100/api/ai-project/complete")).toBe("127.0.0.1");
});
