import { PYLAB_AUTHENTICATOR } from "@pylab/services";
import { describe, expect, it } from "vitest";
import { turnLearner } from "./learner";

const user = { authenticator: PYLAB_AUTHENTICATOR, principalType: "user", principalId: "u1" };

describe("turnLearner", () => {
  it("takes the learner from the current principal, else from the initiator", () => {
    expect(turnLearner({ auth: { current: user as never } })).toEqual({ userId: "u1" });
    expect(turnLearner({ auth: { current: null, initiator: user as never } })).toEqual({ userId: "u1" });
  });

  it("is null without a PyLab session", () => {
    expect(turnLearner({ auth: {} })).toBeNull();
    expect(turnLearner({ auth: { current: { ...user, authenticator: "other" } as never } })).toBeNull();
  });
});
