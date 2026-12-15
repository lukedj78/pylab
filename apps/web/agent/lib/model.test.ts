import { createModelRouter, readModelConfig, userRefOf } from "@pylab/agent-kit";
import { PYLAB_AUTHENTICATOR } from "@pylab/services";
import { describe, expect, it } from "vitest";
import { turnModelSelection } from "./model";

const env = { BETTER_AUTH_SECRET: "a-secret-for-the-test" };
const router = () => createModelRouter(readModelConfig({ ANTHROPIC_API_KEY: "sk-ant-test" }));
const learner = { authenticator: PYLAB_AUTHENTICATOR, principalType: "user", principalId: "u1" } as never;

describe("turnModelSelection", () => {
  it("tags a tutor turn with chat_turn and the session's person, as a reference", () => {
    const selection = turnModelSelection("chat_turn", { auth: { current: learner } }, { router: router(), env });
    expect(selection.modelOptions?.providerOptions.pylab).toEqual({
      purpose: "chat_turn",
      userRef: userRefOf("u1", env),
    });
    expect(JSON.stringify(selection.modelOptions)).not.toContain('"u1"');
  });

  it("tags the assessor's rubric with its own function, for the person of the session that asked", () => {
    const selection = turnModelSelection(
      "code_review_final",
      { auth: { current: null, initiator: learner } },
      { router: router(), env },
    );
    expect(selection.modelOptions?.providerOptions.pylab).toEqual({
      purpose: "code_review_final",
      userRef: userRefOf("u1", env),
    });
    expect(selection.reasoning).toBe("high");
  });

  it("records the call without a person when there is no PyLab session", () => {
    const local = { authenticator: "local-dev", principalType: "user", principalId: "dev" } as never;
    for (const session of [{ auth: {} }, { auth: { current: local } }]) {
      expect(turnModelSelection("chat_turn", session, { router: router(), env }).modelOptions).toEqual({
        providerOptions: { pylab: { purpose: "chat_turn" } },
      });
    }
  });
});
