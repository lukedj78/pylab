import { describe, expect, it } from "vitest";
import {
  type AgentToolSpec,
  agentActions,
  agentAuthority,
  agentTools,
  consentSentence,
  defineAgentTools,
  isAgentToolName,
  type NeverAction,
  toolAuthority,
} from "../src/authority.ts";

const neverActions = agentActions.filter((action) => agentAuthority[action].authority === "never") as NeverAction[];

describe("agent authority (PRD §Tabella di autorità degli agenti)", () => {
  it("has one rule per action", () => {
    expect(Object.keys(agentAuthority).sort()).toEqual([...agentActions].sort());
  });

  it("keeps the PRD's never and ask-first rows", () => {
    for (const action of ["answer_test_item", "submit_exam", "read_hidden_tests", "delete_account"] as const) {
      expect(agentAuthority[action].authority).toBe("never");
    }
    for (const action of [
      "show_practice_solution",
      "switch_learning_path",
      "change_subscription",
      "cancel_subscription",
    ] as const) {
      expect(agentAuthority[action].authority).toBe("ask_first");
    }
    for (const action of ["explain_concept", "explain_traceback", "give_hint", "draft_exercise"] as const) {
      expect(agentAuthority[action].authority).toBe("alone");
    }
  });

  it("treats an unknown tool as never (fail closed)", () => {
    expect(isAgentToolName("read_hidden_tests")).toBe(false);
    expect(toolAuthority("read_hidden_tests").authority).toBe("never");
    expect(toolAuthority("read_hidden_tests")).toEqual(agentAuthority.read_hidden_tests);
    expect(toolAuthority("bash")).toEqual({ authority: "never", why: '"bash" is not a registered PyLab tool.' });
    // An allowed action with no tool yet is not a tool either.
    expect(toolAuthority("draft_exercise").authority).toBe("never");
  });

  it("maps the tutor's tools to their actions", () => {
    expect(isAgentToolName("give_hint")).toBe(true);
    expect(toolAuthority("give_hint").authority).toBe("alone");
    expect(toolAuthority("explain_traceback").authority).toBe("alone");
  });

  it("fills the consent sentence from the input", () => {
    expect(consentSentence(agentAuthority.switch_learning_path.consent, { path: "P2 → P3" })).toBe(
      "Moves you to the P2 → P3 path. Your progress on the current path is kept.",
    );
    expect(consentSentence("Moves you to the {path} path.", {})).toBe("Moves you to the {path} path.");
  });

  it("cannot register a tool for a never action, by type or at run time", () => {
    expect([...neverActions].sort()).toEqual([
      "answer_test_item",
      "delete_account",
      "read_hidden_tests",
      "submit_exam",
    ]);
    for (const action of neverActions) {
      // The registry's type has no room for a never action: this only compiles because of the cast.
      const spec = { role: "tutor", action } as unknown as AgentToolSpec;
      expect(() => defineAgentTools({ [action]: spec }), action).toThrow(/cannot be registered/);
    }
    // Checked by `tsc` (this file is in the package's typecheck): AgentToolSpec["action"] refuses a never action.
    // @ts-expect-error read_hidden_tests is a never action.
    const typed: AgentToolSpec = { role: "assessor", action: "read_hidden_tests" };
    expect(() => defineAgentTools({ peek: typed })).toThrow(/never action/);
    expect(() => defineAgentTools({ x: { role: "tutor", action: "hack" } as unknown as AgentToolSpec })).toThrow(
      /authority table does not have/,
    );
    expect(() => defineAgentTools({ x: { role: "coach", action: "give_hint" } as unknown as AgentToolSpec })).toThrow(
      /role/,
    );
  });

  it("registers allowed actions, and the registry holds none that is never", () => {
    const tools = defineAgentTools({
      give_hint: { role: "tutor", action: "give_hint" },
      show_solution: { role: "tutor", action: "show_practice_solution" },
    });
    expect(Object.keys(tools)).toEqual(["give_hint", "show_solution"]);
    for (const spec of Object.values(agentTools) as AgentToolSpec[]) {
      expect(agentAuthority[spec.action].authority).not.toBe("never");
    }
  });
});
