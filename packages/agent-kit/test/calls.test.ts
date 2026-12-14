import { describe, expect, it } from "vitest";
import { AI_CALLS, aiCall, aiPurposes, effortOf, eveModelSelection } from "../src/calls.ts";
import { ModelConfigError, readModelConfig } from "../src/config.ts";
import { createModelRouter } from "../src/router.ts";

const anthropic = () => createModelRouter(readModelConfig({ ANTHROPIC_API_KEY: "sk-ant-test" }));

describe("AI calls", () => {
  it("sets an explicit effort on every purpose (PRD §Costi AI)", () => {
    for (const purpose of aiPurposes) expect(AI_CALLS[purpose].effort).toMatch(/^(low|medium|high)$/);
    expect(AI_CALLS.hint.effort).toBe("low");
    expect(AI_CALLS.traceback_explain.effort).toBe("low");
    expect(AI_CALLS.exercise_draft.effort).toBe("medium");
    // Escalation only where the learner is stuck or the stakes are high (#55).
    expect(AI_CALLS.hint_escalated.effort).toBe("medium");
    expect(AI_CALLS.traceback_explain_escalated.effort).toBe("medium");
    expect(AI_CALLS.code_review_final.effort).toBe("high");
    expect(AI_CALLS.code_review.effort).toBe("medium");
  });

  it("runs hints and drafts on Haiku and the final-project review on Sonnet by default", () => {
    const router = anthropic();
    for (const purpose of ["hint", "traceback_explain", "exercise_draft", "chat_turn"] as const) {
      expect(aiCall(purpose, { router }).ref.modelId).toBe("claude-haiku-5-5");
    }
    expect(aiCall("code_review", { router }).ref.modelId).toBe("claude-sonnet-5-5");
  });

  it("passes the effort to Claude and caches the system prompt only where it asks for it", () => {
    const router = anthropic();
    const review = aiCall("code_review", { router });
    expect(review.providerOptions).toEqual({ anthropic: { effort: "medium" } });
    expect(review.maxOutputTokens).toBe(AI_CALLS.code_review.maxOutputTokens);
    expect(review.system("rules")).toEqual({
      role: "system",
      content: "rules",
      providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
    });
    expect(aiCall("exercise_draft", { router }).system("brief")).toEqual({ role: "system", content: "brief" });
  });

  it("does the same through the Gateway, whose Claude ids forward the Anthropic options", () => {
    const router = createModelRouter(readModelConfig({}));
    const call = aiCall("code_review", { router });
    expect(call.ref).toEqual({ provider: "gateway", modelId: "anthropic/claude-sonnet-5.5" });
    expect(call.providerOptions).toEqual({ anthropic: { effort: "medium" } });
    expect(call.system("rules").providerOptions).toBeDefined();
  });

  it("leaves effort and caching out for a model that is not Claude", () => {
    const router = createModelRouter(
      readModelConfig({
        AI_MODEL_DEFAULT: "openai-compatible:mock-model",
        AI_OPENAI_COMPATIBLE_BASE_URL: "http://127.0.0.1:1/v1",
        AI_CONTEXT_WINDOW_DEFAULT: "128000",
      }),
    );
    const call = aiCall("hint", { router });
    expect(call.providerOptions).toEqual({});
    expect(call.system("rules")).toEqual({ role: "system", content: "rules" });
  });

  it("reads AI_EFFORT_<PURPOSE> to change one purpose without a release", () => {
    expect(effortOf("hint", { AI_EFFORT_HINT: "Medium" })).toBe("medium");
    expect(effortOf("hint", {})).toBe("low");
    expect(effortOf("hint_escalated", { AI_EFFORT_HINT_ESCALATED: "high" })).toBe("high");
    expect(effortOf("code_review_final", {})).toBe("high");
    expect(() => effortOf("code_review", { AI_EFFORT_CODE_REVIEW: "extreme" })).toThrow(ModelConfigError);
    const router = anthropic();
    expect(aiCall("hint", { router, env: { AI_EFFORT_HINT: "high" } }).providerOptions).toEqual({
      anthropic: { effort: "high" },
    });
  });

  it("gives eve the effort as reasoning, with max mapped to xhigh", () => {
    const router = anthropic();
    expect(eveModelSelection("code_review", { router }).reasoning).toBe("medium");
    expect(eveModelSelection("code_review_final", { router }).reasoning).toBe("high");
    expect(eveModelSelection("chat_turn", { router, env: { AI_EFFORT_CHAT_TURN: "max" } }).reasoning).toBe("xhigh");
  });
});
