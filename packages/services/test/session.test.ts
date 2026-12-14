import type { Auth } from "@pylab/auth";
import { afterEach, describe, expect, it } from "vitest";
import { authenticateLearner, resetSessionAuth } from "../src/index.ts";

const authReturning = (getSession: () => Promise<unknown>) => ({ api: { getSession } }) as unknown as Auth;

afterEach(() => resetSessionAuth(undefined));

describe("the agent's session reader", () => {
  it("turns the app's session into the learner, and nothing else about them", async () => {
    resetSessionAuth(
      authReturning(async () => ({ user: { id: "user-1", email: "anna@a.test", name: "Anna" }, session: {} })),
    );
    expect(await authenticateLearner(new Headers({ cookie: "x" }))).toEqual({ userId: "user-1" });
  });

  it("answers nobody without a session, when reading it fails, or without an auth environment", async () => {
    resetSessionAuth(authReturning(async () => null));
    expect(await authenticateLearner(new Headers())).toBeNull();
    resetSessionAuth(
      authReturning(async () => {
        throw new Error("database down");
      }),
    );
    expect(await authenticateLearner(new Headers())).toBeNull();
    resetSessionAuth(null);
    expect(await authenticateLearner(new Headers())).toBeNull();
  });
});
