import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { HARNESS_SOURCE } from "../src/harness/source.ts";

it("embedded harness matches harness.py (run `pnpm gen:harness`)", () => {
  const file = readFileSync(new URL("../src/harness/harness.py", import.meta.url), "utf8");
  expect(HARNESS_SOURCE).toBe(file);
});
