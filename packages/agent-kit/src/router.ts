import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { gateway, type LanguageModel, type TranscriptionModel } from "ai";
import {
  CLAUDE_CONTEXT_WINDOW,
  isClaude,
  type ModelConfig,
  ModelConfigError,
  type ModelRef,
  type ModelTask,
  readModelConfig,
  toGatewayModelId,
} from "./config.ts";
import { meteredModel, type Route } from "./metered.ts";
import { getSpendLedger, type SpendLedger } from "./spend.ts";

/** A Gateway id (`provider/model`) or an AI SDK model instance: what both eve and the AI SDK accept. */
export type ModelHandle = LanguageModel;

export type ResolvedModel = {
  task: ModelTask;
  ref: ModelRef;
  handle: ModelHandle;
  /** Undefined only for a non-Claude Gateway model, whose window eve reads from the Gateway's catalog. */
  contextWindowTokens?: number;
};

export type ModelRouter = {
  readonly config: ModelConfig;
  resolve(task: ModelTask): ResolvedModel;
  /** The speech-to-text model, or null when AI_MODEL_TRANSCRIBE is not set (speaking is then not offered). */
  transcription(): TranscriptionModel | null;
};

export type RouterOptions = { ledger?: () => SpendLedger };

export function createModelRouter(config: ModelConfig, options: RouterOptions = {}): ModelRouter {
  const ledger = options.ledger ?? getSpendLedger;
  let openAICompatible: ReturnType<typeof createOpenAICompatible> | undefined;
  let anthropic: ReturnType<typeof createAnthropic> | undefined;
  // One metered instance per task, so its budget warnings are logged once a month, not once a turn.
  const metered = new Map<ModelTask, ModelHandle>();
  const handleOf = (task: ModelTask, ref: ModelRef): ModelHandle => {
    // A Gateway id stays a string: eve and the AI SDK route it through the AI Gateway themselves (its spend shows on
    // the Gateway's dashboard).
    if (ref.provider === "gateway") return ref.modelId;
    if (ref.provider === "anthropic") {
      const cached = metered.get(task);
      if (cached) return cached;
      if (!config.anthropic.apiKey) throw new ModelConfigError("ANTHROPIC_API_KEY is required for anthropic models");
      anthropic ??= createAnthropic({ apiKey: config.anthropic.apiKey });
      const primary: Route = { model: anthropic(ref.modelId), provider: "anthropic", modelId: ref.modelId };
      const gatewayId = toGatewayModelId(ref.modelId);
      const fallback: Route | undefined =
        config.fallback === "gateway"
          ? { model: gateway(gatewayId), provider: "gateway", modelId: gatewayId }
          : undefined;
      const handle = meteredModel({ task, primary, ...(fallback ? { fallback } : {}), ledger, budget: config.budget });
      metered.set(task, handle);
      return handle;
    }
    const { baseURL, apiKey } = config.openAICompatible;
    if (!baseURL) throw new ModelConfigError("AI_OPENAI_COMPATIBLE_BASE_URL is required for openai-compatible");
    openAICompatible ??= createOpenAICompatible({
      name: "openai-compatible",
      baseURL,
      apiKey,
      includeUsage: true, // token usage while streaming, so eve's limits and cost tracking see it
      // Ask for response_format json_schema: the assessor's structured draft needs it, and Anthropic's
      // OpenAI-compatible endpoint rejects the json_object the SDK sends otherwise.
      supportsStructuredOutputs: true,
    });
    return openAICompatible(ref.modelId);
  };
  return {
    config,
    transcription() {
      const ref = config.transcription;
      return ref ? gateway.transcriptionModel(ref.modelId) : null;
    },
    resolve(task) {
      const ref = config.models[task] ?? config.models.default;
      if (!ref) throw new ModelConfigError(`no model configured for "${task}": set AI_MODEL_DEFAULT`);
      const contextWindowTokens =
        config.contextWindows[task] ??
        config.contextWindows.default ??
        (isClaude(ref) ? CLAUDE_CONTEXT_WINDOW : undefined);
      if (ref.provider !== "gateway" && !contextWindowTokens) {
        // eve cannot plan compaction for a model instance without it, and refuses to start.
        throw new ModelConfigError(
          `AI_CONTEXT_WINDOW_${task.toUpperCase()} or AI_CONTEXT_WINDOW_DEFAULT is required for ${ref.provider}:${ref.modelId}`,
        );
      }
      return { task, ref, handle: handleOf(task, ref), ...(contextWindowTokens ? { contextWindowTokens } : {}) };
    },
  };
}

const g = globalThis as unknown as { __pylabModelRouter?: ModelRouter };

/** The process router, built from the environment on first use (never at import or build time). */
export function getModelRouter(): ModelRouter {
  g.__pylabModelRouter ??= createModelRouter(readModelConfig());
  return g.__pylabModelRouter;
}

/** For tests: forget the cached router so the next call reads the environment again. */
export function resetModelRouter() {
  g.__pylabModelRouter = undefined;
}
