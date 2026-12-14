import {
  APICallError,
  type LanguageModelV4,
  type LanguageModelV4CallOptions,
  type LanguageModelV4Middleware,
  type LanguageModelV4StreamPart,
  type LanguageModelV4Usage,
} from "@ai-sdk/provider";
import { wrapLanguageModel } from "ai";
import { type BudgetConfig, type ModelTask, toAnthropicModelId } from "./config.ts";
import { estimateCostUsd, monthKey, type SpendLedger, type SpendProvider, type TokenUsage } from "./spend.ts";

/** A model instance and how its calls are priced. */
export type Route = { model: LanguageModelV4; provider: SpendProvider; modelId: string };

export type MeteredOptions = {
  task: ModelTask;
  primary: Route;
  /** Taken when the primary fails for a reason another route can fix, or the monthly budget is spent. */
  fallback?: Route;
  ledger: () => SpendLedger;
  budget: BudgetConfig;
  now?: () => Date;
  log?: Pick<Console, "info" | "warn" | "error">;
};

const toTokens = (usage: LanguageModelV4Usage): TokenUsage => ({
  inputTokens: usage.inputTokens.total ?? 0,
  cacheReadTokens: usage.inputTokens.cacheRead ?? 0,
  cacheWriteTokens: usage.inputTokens.cacheWrite ?? 0,
  outputTokens: usage.outputTokens.total ?? 0,
});

/**
 * What a log may say about a failed call: never the raw error, whose request body holds the learner's messages and
 * whose response body can echo them.
 */
export function describeError(error: unknown): string {
  const name = error instanceof Error ? error.name : typeof error;
  const status = APICallError.isInstance(error) ? ` ${error.statusCode ?? "no status"}` : "";
  const message = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 200) : "";
  return `${name}${status}${message ? `: ${message}` : ""}`;
}

/**
 * Whether an Anthropic failure is one the Gateway can get past: no answer at all, a bad or unpaid key, an exhausted
 * credit or spend limit, a rate limit, or an outage. A malformed request (other 4xx) would fail there too, and a call
 * the person aborted stays aborted.
 */
export function shouldFallBack(error: unknown): boolean {
  if (error instanceof Error && error.name === "AbortError") return false;
  if (!APICallError.isInstance(error)) return true;
  const status = error.statusCode;
  if (status === undefined) return true;
  if ([401, 402, 403, 408, 429].includes(status) || status >= 500) return true;
  return /credit balance|billing|spend limit|usage limit/i.test(`${error.message} ${error.responseBody ?? ""}`);
}

/**
 * Wraps a model so every call is priced and recorded in the spend ledger, and, when a fallback route exists, an
 * Anthropic call that fails (before its first token) or would go over the monthly budget goes to the fallback.
 * A failure in the middle of a stream is not retried: part of the answer has already reached the person.
 */
export function meteredModel(options: MeteredOptions): LanguageModelV4 {
  const { task, primary, fallback, ledger, budget } = options;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? console;
  const warned = new Set<string>();

  const record = async (
    route: Route,
    usage: LanguageModelV4Usage,
    usedFallback: boolean,
    who: { purpose?: string; userRef?: string } = {},
  ) => {
    const tokens = toTokens(usage);
    const priceId = route.provider === "gateway" ? toAnthropicModelId(route.modelId) : route.modelId;
    const usd = priceId ? estimateCostUsd(priceId, tokens) : undefined;
    const at = now();
    try {
      await ledger().record({
        at,
        task,
        provider: route.provider,
        modelId: route.modelId,
        usage: tokens,
        ...(usd !== undefined ? { usd } : {}),
        fallback: usedFallback,
        ...(who.purpose ? { purpose: who.purpose } : {}),
        ...(who.userRef ? { userRef: who.userRef } : {}),
      });
      // One line per call: Vercel's logs can be searched and summed by task, provider and model.
      log.info(
        `[ai-spend] ${JSON.stringify({ task, provider: route.provider, model: route.modelId, usd, ...tokens, fallback: usedFallback, ...(who.purpose ? { purpose: who.purpose } : {}) })}`,
      );
      if (route.provider === "anthropic" && budget.anthropicMonthlyUsd) await checkBudget(at);
    } catch (error) {
      log.error(`[ai-spend] could not record spend (${describeError(error)})`);
    }
  };

  const checkBudget = async (at: Date) => {
    const limit = budget.anthropicMonthlyUsd;
    if (!limit) return;
    const spent = await ledger().monthToDate("anthropic", at);
    const month = monthKey(at);
    if (spent >= limit && !warned.has(`${month}:over`)) {
      warned.add(`${month}:over`);
      log.error(
        `[ai-budget] Anthropic spend this month is about $${spent.toFixed(2)}, at or over the $${limit} budget: ${fallback ? "calls now go through the AI Gateway" : "no fallback is configured"}`,
      );
    } else if (spent >= limit * budget.warnAt && !warned.has(`${month}:warn`)) {
      warned.add(`${month}:warn`);
      log.warn(
        `[ai-budget] Anthropic spend this month is about $${spent.toFixed(2)}, ${Math.round((spent / limit) * 100)}% of the $${limit} budget`,
      );
    }
  };

  const overBudget = async () => {
    const limit = budget.anthropicMonthlyUsd;
    if (!limit || !fallback || primary.provider !== "anthropic") return false;
    return (await ledger().monthToDate("anthropic", now())) >= limit;
  };

  const meterStream = (
    route: Route,
    stream: ReadableStream<LanguageModelV4StreamPart>,
    usedFallback: boolean,
    who: { purpose?: string; userRef?: string },
  ) =>
    stream.pipeThrough(
      new TransformStream<LanguageModelV4StreamPart, LanguageModelV4StreamPart>({
        transform(part, controller) {
          if (part.type === "finish") void record(route, part.usage, usedFallback, who);
          controller.enqueue(part);
        },
      }),
    );

  /** What `aiCall` put under `providerOptions.pylab`: the kind of call and a reference to who asked. */
  const whoOf = (params: LanguageModelV4CallOptions): { purpose?: string; userRef?: string } => {
    const own = params.providerOptions?.pylab;
    return {
      ...(typeof own?.purpose === "string" ? { purpose: own.purpose } : {}),
      ...(typeof own?.userRef === "string" ? { userRef: own.userRef } : {}),
    };
  };

  /** The call as the provider sees it: without our own `pylab` options, which are for the ledger only. */
  const forProvider = (params: LanguageModelV4CallOptions): LanguageModelV4CallOptions => {
    if (!params.providerOptions || !("pylab" in params.providerOptions)) return params;
    const { pylab: _ledgerOnly, ...rest } = params.providerOptions;
    return { ...params, providerOptions: rest };
  };

  const generateOn = async (route: Route, params: LanguageModelV4CallOptions, usedFallback: boolean) => {
    const result = await route.model.doGenerate(forProvider(params));
    await record(route, result.usage, usedFallback, whoOf(params));
    return result;
  };

  const streamOn = async (route: Route, params: LanguageModelV4CallOptions, usedFallback: boolean) => {
    const result = await route.model.doStream(forProvider(params));
    return { ...result, stream: meterStream(route, result.stream, usedFallback, whoOf(params)) };
  };

  const middleware: LanguageModelV4Middleware = {
    specificationVersion: "v4",
    async wrapGenerate({ params }) {
      if (fallback && (await overBudget())) return generateOn(fallback, params, true);
      try {
        return await generateOn(primary, params, false);
      } catch (error) {
        if (!fallback || !shouldFallBack(error)) throw error;
        log.warn(
          `[ai-fallback] ${primary.provider}:${primary.modelId} failed (${describeError(error)}), using ${fallback.modelId}`,
        );
        return generateOn(fallback, params, true);
      }
    },
    async wrapStream({ params }) {
      if (fallback && (await overBudget())) return streamOn(fallback, params, true);
      try {
        return await streamOn(primary, params, false);
      } catch (error) {
        if (!fallback || !shouldFallBack(error)) throw error;
        log.warn(
          `[ai-fallback] ${primary.provider}:${primary.modelId} failed (${describeError(error)}), using ${fallback.modelId}`,
        );
        return streamOn(fallback, params, true);
      }
    },
  };

  return wrapLanguageModel({ model: primary.model, middleware }) as LanguageModelV4;
}
