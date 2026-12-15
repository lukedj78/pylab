import { PYLAB_AUTHENTICATOR } from "@pylab/services";
import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  giveHint: vi.fn(),
  explainError: vi.fn(),
  nextRubricAsk: vi.fn(),
  submitRubricDraft: vi.fn(),
}));
vi.mock("@pylab/services", async (importOriginal) => ({ ...(await importOriginal<object>()), ...services }));

import { RUBRIC_MAX_CALLS } from "@pylab/services";
import explainTraceback from "./explain_traceback";
import giveHint from "./give_hint";
import reviewFinalProject from "./review_final_project";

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

describe("review_final_project (#164)", () => {
  const attemptId = "00000000-0000-4000-8000-000000000001";
  const ask = (run: number, tryNumber = 1) => ({
    kind: "ask",
    run,
    try: tryNumber,
    message: `run ${run}`,
    outputSchema: { type: "object" },
  });

  /** A workflow context whose assessor answers these turns in order, recording what it was sent. */
  function workflow(signedIn: boolean, turns: { status: string; data?: unknown; error?: { message: string } }[]) {
    const sent: { agent: string; message: unknown; options: unknown }[] = [];
    const ctx = {
      ...session(signedIn),
      abortSignal: new AbortController().signal,
      agent: (agent: string) => ({
        send: async (message: unknown, options: unknown) => {
          sent.push({ agent, message, options });
          const turn = turns[sent.length - 1];
          return { result: async () => turn };
        },
      }),
    };
    return { ctx, sent };
  }

  it("refuses without a PyLab session and asks nothing", async () => {
    const { ctx, sent } = workflow(false, []);
    expect(await run(reviewFinalProject)({ attemptId, lang: "en" }, ctx)).toHaveProperty("error");
    expect(services.nextRubricAsk).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it("asks the assessor each run in a session of its own and hands every draft back to the services", async () => {
    services.nextRubricAsk.mockResolvedValueOnce(ask(1)).mockResolvedValueOnce(ask(2));
    services.submitRubricDraft
      .mockResolvedValueOnce({ kind: "held", met: true, finished: false })
      .mockResolvedValueOnce({ kind: "held", met: true, finished: true });
    const draft = { criteria: [] };
    const { ctx, sent } = workflow(true, [
      { status: "completed", data: draft },
      { status: "completed", data: draft },
    ]);
    expect(await run(reviewFinalProject)({ attemptId, lang: "it" }, ctx)).toEqual({ status: "decided" });
    expect(sent.map((s) => [s.agent, s.message])).toEqual([
      ["assessor", "run 1"],
      ["assessor", "run 2"],
    ]);
    expect(sent[0]?.options).toMatchObject({ outputSchema: { type: "object" } });
    expect(services.nextRubricAsk).toHaveBeenCalledWith({ userId: "u1" }, { attemptId, lang: "it" });
    expect(services.submitRubricDraft).toHaveBeenLastCalledWith(
      { userId: "u1" },
      { attemptId, run: 2, try: 1, draft, lang: "it" },
    );
  });

  it("stops, still assessing, when the assessor fails, a run is stuck or another grading asks; says none when nothing waits", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    services.nextRubricAsk.mockResolvedValueOnce(ask(1));
    const failed = workflow(true, [{ status: "failed", error: { message: "overloaded" } }]);
    services.submitRubricDraft.mockResolvedValueOnce({ kind: "refused", problems: ["no_answer"], finished: false });
    expect(await run(reviewFinalProject)({ attemptId, lang: "en" }, failed.ctx)).toEqual({ status: "assessing" });
    // The failed turn is stored as a try, so the calls stay bounded.
    expect(services.submitRubricDraft).toHaveBeenCalledWith(
      { userId: "u1" },
      { attemptId, run: 1, try: 1, draft: null, lang: "en", answered: false },
    );
    expect(quiet).toHaveBeenCalledWith(expect.stringContaining("overloaded"));

    services.nextRubricAsk.mockResolvedValueOnce({ kind: "stuck" });
    expect(await run(reviewFinalProject)({ attemptId, lang: "en" }, workflow(true, []).ctx)).toEqual({
      status: "assessing",
    });
    // Another grading holds the attempt (the one the hand-in started, #166): nothing is asked here.
    services.nextRubricAsk.mockResolvedValueOnce({ kind: "busy" });
    const busy = workflow(true, []);
    expect(await run(reviewFinalProject)({ attemptId, lang: "en" }, busy.ctx)).toEqual({ status: "assessing" });
    expect(busy.sent).toEqual([]);
    services.nextRubricAsk.mockResolvedValueOnce({ kind: "none" });
    expect(await run(reviewFinalProject)({ attemptId, lang: "en" }, workflow(true, []).ctx)).toEqual({
      status: "none",
    });
    quiet.mockRestore();
  });

  it("never asks more than the services' bound, even if they kept asking", async () => {
    expect(RUBRIC_MAX_CALLS).toBe(6);
    services.nextRubricAsk.mockResolvedValue(ask(1));
    services.submitRubricDraft.mockResolvedValue({ kind: "refused", problems: ["schema"], finished: false });
    const turns = Array.from({ length: 10 }, () => ({ status: "completed", data: null }));
    const { ctx, sent } = workflow(true, turns);
    expect(await run(reviewFinalProject)({ attemptId, lang: "en" }, ctx)).toEqual({ status: "assessing" });
    expect(sent).toHaveLength(RUBRIC_MAX_CALLS);
  });
});
