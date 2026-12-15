import { readFileSync } from "node:fs";
import { ASSESSOR_INSTRUCTIONS } from "@pylab/exam";
import { describe, expect, it } from "vitest";

/**
 * The assessor is asked two ways (#166): as the eve subagent, whose system prompt is its instructions.md, and by the
 * services after a hand-in, with `ASSESSOR_INSTRUCTIONS`. The agent may not import @pylab/exam (boundaries.json), so
 * the two copies are kept the same here.
 */
describe("the assessor's instructions", () => {
  it("are the same for the eve subagent and for the services' call", () => {
    const file = readFileSync(new URL("../agent/subagents/assessor/instructions.md", import.meta.url), "utf8");
    expect(file).toBe(ASSESSOR_INSTRUCTIONS);
  });
});
