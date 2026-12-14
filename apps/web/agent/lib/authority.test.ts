import { readdirSync } from "node:fs";
import { agentActions, agentAuthority, agentTools, isAgentToolName } from "@pylab/contracts";
import { describe, expect, it } from "vitest";
import agent from "../agent";
import { approvalFor, authorityPolicy } from "./authority";

const toolsDir = new URL("../tools/", import.meta.url);
const toolFiles = readdirSync(toolsDir)
  .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
  .map((file) => file.replace(/\.ts$/, ""));

const policyContext = (toolName: string) =>
  ({ toolName, callId: "call_1", abortSignal: new AbortController().signal }) as unknown as Parameters<
    typeof authorityPolicy
  >[0];

const neverActions = agentActions.filter((action) => agentAuthority[action].authority === "never");

describe("the agent follows the authority table", () => {
  it("has no default tools and gates every call with the table", () => {
    const config = agent as unknown as { defaultTools: unknown; approval: unknown };
    expect(config.defaultTools).toBe(false);
    expect(config.approval).toBe(authorityPolicy);
  });

  it("has one file per registered tool, and registers every file", () => {
    expect(toolFiles.sort()).toEqual(Object.keys(agentTools).sort());
    for (const file of toolFiles) expect(isAgentToolName(file)).toBe(true);
  });

  it("has no tool file and no registry row for a never action", () => {
    for (const action of neverActions) {
      expect(toolFiles, action).not.toContain(action);
      expect(isAgentToolName(action), action).toBe(false);
    }
    for (const [name, spec] of Object.entries(agentTools) as [string, { action: keyof typeof agentAuthority }][]) {
      expect(agentAuthority[spec.action].authority, name).not.toBe("never");
    }
  });

  it("asks first for ask-first tools and never for the others", async () => {
    for (const [name, spec] of Object.entries(agentTools) as [string, { action: keyof typeof agentAuthority }][]) {
      const tool = (await import(new URL(`${name}.ts`, toolsDir).href)).default as { approval?: unknown };
      const rule = agentAuthority[spec.action];
      if (rule.authority === "ask_first") {
        expect(tool.approval, name).toMatchObject({ request: expect.any(Function), prompt: expect.any(Function) });
      } else {
        expect(typeof tool.approval, name).toBe("function");
      }
    }
  });

  it("refuses to build an approval for a tool that takes a never action", () => {
    // Only reachable through a cast: the registry's type has no row for a never action.
    expect(() => approvalFor("read_hidden_tests" as never)).toThrow();
  });

  it("denies never actions, eve's default tools and unknown tools", () => {
    for (const name of [...neverActions, "bash", "read_file", "web_fetch", "agent", "assessor", "solve_exam"]) {
      expect(authorityPolicy(policyContext(name)), name).toMatchObject({ type: "denied", reason: expect.any(String) });
    }
  });

  it("gives the model the table's reason when it denies a never action", () => {
    expect(authorityPolicy(policyContext("read_hidden_tests"))).toEqual({
      type: "denied",
      reason: agentAuthority.read_hidden_tests.why,
    });
  });
});
