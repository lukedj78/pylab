import { aiCall, type ModelRouter } from "@pylab/agent-kit";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { routerAiProjectModel } from "../src/ai-project.ts";

type CallOptions = Parameters<MockLanguageModelV4["doGenerate"]>[0];

// The real model behind /api/ai-project/complete, on a mock provider: what reaches the provider and what comes back.
function setup(text = "ok") {
  const calls: CallOptions[] = [];
  const handle = new MockLanguageModelV4({
    modelId: "claude-haiku-5-5",
    doGenerate: async (options) => {
      calls.push(options);
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: "end_turn" },
        usage: {
          inputTokens: { total: 120, noCache: 120, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 8, text: 8, reasoning: 0 },
        },
        warnings: [],
      };
    },
  });
  const ref = { provider: "anthropic" as const, modelId: "claude-haiku-5-5" };
  const router = {
    config: {} as ModelRouter["config"],
    resolve: (task) => ({ task, ref, handle }),
    transcription: () => null,
  } satisfies ModelRouter;
  const model = routerAiProjectModel(aiCall("ai_project", { router }), { router });
  return { model, calls };
}

describe("the AI project's model (#20)", () => {
  it("passes a program's own system message to the model, after PyLab's (#24 live eval)", async () => {
    const { model, calls } = setup("positive");
    const reply = await model.call(
      {
        messages: [
          { role: "system", content: "Label the review." },
          { role: "user", content: "Great value." },
        ],
      },
      "user-1",
      AbortSignal.timeout(5_000),
    );
    expect(reply.text).toBe("positive");
    expect(reply.usage).toEqual({ inputTokens: 120, outputTokens: 8 });
    const prompt = calls[0]?.prompt ?? [];
    expect(prompt.map((message) => message.role)).toEqual(["system", "system", "user"]);
    expect(prompt[1]).toMatchObject({ role: "system", content: "Label the review." });
  });

  it("answers a program with no system message as before", async () => {
    const { model, calls } = setup();
    await model.call({ messages: [{ role: "user", content: "hi" }] }, "user-1", AbortSignal.timeout(5_000));
    expect(calls[0]?.prompt.map((message) => message.role)).toEqual(["system", "user"]);
  });
});
