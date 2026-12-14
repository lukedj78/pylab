import { PYLAB_AUTHENTICATOR } from "@pylab/services";
import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({ giveHint: vi.fn(), explainError: vi.fn() }));
vi.mock("@pylab/services", async (importOriginal) => ({ ...(await importOriginal<object>()), ...services }));

import explainTraceback from "./explain_traceback";
import giveHint from "./give_hint";

type Run = (input: unknown, ctx: unknown) => Promise<unknown>;
const run = (tool: unknown): Run => (tool as { execute: Run }).execute;
const session = (signedIn: boolean) => ({
  session: {
    auth: {
      current: signedIn ? { authenticator: PYLAB_AUTHENTICATOR, principalType: "user", principalId: "u1" } : null,
    },
  },
});
const hint = { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "x = 1", lang: "en" };
const error = { code: "1/0", errorType: "ZeroDivisionError", message: "division by zero", line: 1, lang: "it" };

beforeEach(() => vi.resetAllMocks());

describe("give_hint", () => {
  it("refuses without a PyLab session and calls no service", async () => {
    expect(await run(giveHint)(hint, session(false))).toHaveProperty("error");
    expect(services.giveHint).not.toHaveBeenCalled();
  });

  it("gives the hint for the learner of the session", async () => {
    services.giveHint.mockResolvedValue({ level: 1 });
    expect(await run(giveHint)(hint, session(true))).toEqual({ level: 1 });
    expect(services.giveHint).toHaveBeenCalledWith({ userId: "u1" }, hint);
  });

  it("names the daily limit, and hides any other failure", async () => {
    services.giveHint.mockRejectedValueOnce(Object.assign(new Error("cap"), { name: "DailyLimitError" }));
    expect(await run(giveHint)(hint, session(true))).toEqual({ error: "daily_limit" });
    services.giveHint.mockRejectedValueOnce(new Error("boom"));
    expect(await run(giveHint)(hint, session(true))).toEqual({ error: "not_available" });
  });
});

describe("explain_traceback", () => {
  it("refuses without a PyLab session", async () => {
    expect(await run(explainTraceback)(error, session(false))).toHaveProperty("error");
    expect(services.explainError).not.toHaveBeenCalled();
  });

  it("passes the error, and the exercise only when both ids are known", async () => {
    services.explainError.mockResolvedValue({ text: "ok" });
    await run(explainTraceback)({ ...error, traceback: "" }, session(true));
    expect(services.explainError).toHaveBeenLastCalledWith(
      { userId: "u1" },
      {
        code: "1/0",
        error: { type: "ZeroDivisionError", message: "division by zero", line: 1, traceback: "" },
        lang: "it",
      },
    );
    await run(explainTraceback)({ ...error, traceback: "", lessonId: "l", itemId: "i" }, session(true));
    expect(services.explainError).toHaveBeenLastCalledWith(
      { userId: "u1" },
      expect.objectContaining({ lessonId: "l", itemId: "i" }),
    );
    await run(explainTraceback)({ ...error, traceback: "", lessonId: "l" }, session(true));
    expect(services.explainError.mock.lastCall?.[1]).not.toHaveProperty("lessonId");
  });
});
