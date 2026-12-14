import { describe, expect, it } from "vitest";
import { agentActions, agentAuthority, consentSentence, isAgentToolName, toolAuthority } from "../src/authority.ts";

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
    expect(toolAuthority("bash").authority).toBe("never");
  });

  it("fills the consent sentence from the input", () => {
    expect(consentSentence(agentAuthority.switch_learning_path.consent, { path: "P2 → P3" })).toBe(
      "Moves you to the P2 → P3 path. Your progress on the current path is kept.",
    );
    expect(consentSentence("Moves you to the {path} path.", {})).toBe("Moves you to the {path} path.");
  });
});
