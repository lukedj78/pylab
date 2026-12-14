import { describe, expect, it } from "vitest";
import { eveModelSelection } from "../src/calls.ts";
import {
  CLAUDE_CONTEXT_WINDOW,
  DEFAULT_MODEL,
  ModelConfigError,
  readModelConfig,
  toAnthropicModelId,
  toGatewayModelId,
} from "../src/config.ts";
import { createModelRouter } from "../src/router.ts";

describe("model router", () => {
  it("defaults to Claude on the Gateway with no configuration and no Anthropic key", () => {
    expect(DEFAULT_MODEL).toBe("gateway:anthropic/claude-haiku-5.5");
    const router = createModelRouter(readModelConfig({}));
    const chat = router.resolve("chat");
    expect(chat.ref).toEqual({ provider: "gateway", modelId: "anthropic/claude-haiku-5.5" });
    expect(chat.handle).toBe("anthropic/claude-haiku-5.5");
    // A Claude model through the Gateway gets the same small window and effort as on Anthropic.
    expect(eveModelSelection("chat_turn", { router })).toEqual({
      model: "anthropic/claude-haiku-5.5",
      reasoning: "low",
      modelContextWindowTokens: CLAUDE_CONTEXT_WINDOW,
    });
    expect(router.resolve("assess").ref.modelId).toBe("anthropic/claude-sonnet-5.5");
    expect(router.resolve("generate").ref.modelId).toBe("anthropic/claude-haiku-5.5");
  });

  it("prefers Anthropic when ANTHROPIC_API_KEY is set, with the Gateway as fallback", () => {
    const config = readModelConfig({ ANTHROPIC_API_KEY: "sk-ant-test" });
    expect(config.models.chat).toEqual({ provider: "anthropic", modelId: "claude-haiku-5-5" });
    expect(config.models.assess).toEqual({ provider: "anthropic", modelId: "claude-sonnet-5-5" });
    expect(config.fallback).toBe("gateway");
    const selection = eveModelSelection("chat_turn", { router: createModelRouter(config) });
    expect(typeof selection.model).toBe("object");
    expect(selection.modelContextWindowTokens).toBe(CLAUDE_CONTEXT_WINDOW);
    expect(selection.reasoning).toBe("low");
  });

  it("lets AI_PROVIDER force the Gateway, and refuses anthropic without a key", () => {
    expect(readModelConfig({ ANTHROPIC_API_KEY: "k", AI_PROVIDER: "gateway" }).models.chat?.provider).toBe("gateway");
    expect(() => readModelConfig({ AI_PROVIDER: "anthropic" })).toThrow(/ANTHROPIC_API_KEY/);
    expect(() => readModelConfig({ AI_PROVIDER: "openai" })).toThrow(ModelConfigError);
  });

  it("keeps the same metered instance per task", () => {
    const router = createModelRouter(readModelConfig({ ANTHROPIC_API_KEY: "k" }));
    expect(router.resolve("chat").handle).toBe(router.resolve("chat").handle);
  });

  it("turns the fallback off with AI_FALLBACK=none or when the Gateway is not allowed", () => {
    expect(readModelConfig({ ANTHROPIC_API_KEY: "k", AI_FALLBACK: "none" }).fallback).toBeUndefined();
    expect(readModelConfig({ ANTHROPIC_API_KEY: "k", AI_PROVIDERS_ALLOWED: "anthropic" }).fallback).toBeUndefined();
  });

  it("reads the monthly budget", () => {
    const config = readModelConfig({ AI_ANTHROPIC_MONTHLY_BUDGET_USD: "200", AI_BUDGET_WARN_AT: "0.9" });
    expect(config.budget).toEqual({ anthropicMonthlyUsd: 200, warnAt: 0.9 });
    expect(readModelConfig({}).budget).toEqual({ warnAt: 0.8 });
    expect(() => readModelConfig({ AI_BUDGET_WARN_AT: "2" })).toThrow(/AI_BUDGET_WARN_AT/);
  });

  it("maps Claude ids between Anthropic and the Gateway", () => {
    expect(toGatewayModelId("claude-sonnet-5-5")).toBe("anthropic/claude-sonnet-5.5");
    expect(toGatewayModelId("claude-opus-5")).toBe("anthropic/claude-opus-5");
    expect(toAnthropicModelId("anthropic/claude-haiku-5.5")).toBe("claude-haiku-5-5");
    expect(toAnthropicModelId("openai/gpt-5-mini")).toBeUndefined();
  });

  it("takes a task's own model over the default", () => {
    const router = createModelRouter(
      readModelConfig({ AI_MODEL_DEFAULT: "gateway:openai/gpt-5-mini", AI_MODEL_ASSESS: "gateway:openai/gpt-5" }),
    );
    expect(router.resolve("assess").ref.modelId).toBe("openai/gpt-5");
    // A pinned default also covers the tasks without their own model.
    expect(router.resolve("chat").ref.modelId).toBe("openai/gpt-5-mini");
  });

  it("builds an openai-compatible instance with its context window", () => {
    const router = createModelRouter(
      readModelConfig({
        AI_MODEL_DEFAULT: "openai-compatible:mock-model",
        AI_OPENAI_COMPATIBLE_BASE_URL: "http://127.0.0.1:1/v1",
        AI_CONTEXT_WINDOW_DEFAULT: "128_000",
      }),
    );
    const selection = eveModelSelection("chat_turn", { router });
    expect(typeof selection.model).toBe("object");
    expect(selection.modelContextWindowTokens).toBe(128_000);
    // Effort is Claude's: another model keeps its own default.
    expect(selection.reasoning).toBeUndefined();
    expect((selection.model as { supportsStructuredOutputs?: boolean }).supportsStructuredOutputs).toBe(true);
  });

  it("refuses an instance without a context window, a missing base URL, and a provider not allowed", () => {
    expect(() =>
      createModelRouter(
        readModelConfig({ AI_MODEL_DEFAULT: "openai-compatible:m", AI_OPENAI_COMPATIBLE_BASE_URL: "http://x/v1" }),
      ).resolve("chat"),
    ).toThrow(ModelConfigError);
    expect(() =>
      createModelRouter(
        readModelConfig({ AI_MODEL_DEFAULT: "openai-compatible:m", AI_CONTEXT_WINDOW_DEFAULT: "1000" }),
      ).resolve("chat"),
    ).toThrow(/BASE_URL/);
    expect(() => readModelConfig({ AI_MODEL_DEFAULT: "openai-compatible:m", AI_PROVIDERS_ALLOWED: "gateway" })).toThrow(
      /AI_PROVIDERS_ALLOWED/,
    );
    expect(() => readModelConfig({ AI_MODEL_DEFAULT: "gpt-5-mini" })).toThrow(/names no provider/);
  });
});

describe("transcription model", () => {
  it("is off unless AI_MODEL_TRANSCRIBE is set", () => {
    expect(createModelRouter(readModelConfig({})).transcription()).toBeNull();
  });

  it("resolves a gateway model", () => {
    const router = createModelRouter(readModelConfig({ AI_MODEL_TRANSCRIBE: "gateway:openai/gpt-4o-mini-transcribe" }));
    expect(router.config.transcription).toEqual({ provider: "gateway", modelId: "openai/gpt-4o-mini-transcribe" });
    expect(router.transcription()).not.toBeNull();
  });

  it("refuses another provider", () => {
    expect(() => readModelConfig({ AI_MODEL_TRANSCRIBE: "openai-compatible:whisper" })).toThrow(/gateway/);
  });
});
