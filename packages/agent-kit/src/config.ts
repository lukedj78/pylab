import { z } from "zod";

/**
 * Model configuration, read from the environment, as in Kairos (names per service, not per vendor). Which provider and
 * which model serve a task is configuration, never code.
 *
 *   AI_PROVIDER                   which provider serves the default Claude models: "auto" (default), "anthropic" or
 *                                 "gateway". "auto" picks Anthropic when ANTHROPIC_API_KEY is set (the monthly
 *                                 Anthropic credit is spent first), else the Vercel AI Gateway.
 *   AI_MODEL_DEFAULT              model for every task without its own (`provider:model`); overrides AI_PROVIDER
 *   AI_MODEL_<TASK>               model for one task (CHAT, ASSESS, GENERATE, REVIEW); overrides AI_PROVIDER
 *   AI_CONTEXT_WINDOW_DEFAULT     tokens the endpoint serves; required for openai-compatible. For Anthropic it
 *                                 defaults to CLAUDE_CONTEXT_WINDOW; the Gateway's catalog is read by eve itself.
 *   AI_CONTEXT_WINDOW_<TASK>      same, per task
 *   AI_MODEL_TRANSCRIBE           speech-to-text model for spoken answers (placement test). No default: unset means
 *                                 speaking is not offered, and the placement level rests on the other three skills.
 *                                 Gateway only (e.g. `gateway:openai/gpt-4o-mini-transcribe`); which route keeps the
 *                                 in the EU.
 *   AI_FALLBACK                   "gateway" (default) or "none": when an Anthropic call fails for a reason another
 *                                 route can fix (credit or spend limit, rate limit, outage, bad key) or the monthly
 *                                 budget is spent, the same Claude model is called through the AI Gateway instead.
 *   AI_ANTHROPIC_MONTHLY_BUDGET_USD  estimated Anthropic spend per calendar month (UTC) after which calls go to the
 *                                 fallback. Unset: no cap in the app (the Console's spend limit still applies).
 *   AI_BUDGET_WARN_AT             share of the budget that logs a warning once a month (default 0.8)
 *   AI_USD_PER_EUR               the one exchange rate between the ledger (US dollars) and the AI project's cap
 *                                 (euros, an admin setting): dollars for one euro (default 1.15). Set it to the current rate.
 *   AI_PROVIDERS_ALLOWED          optional guard, comma-separated (e.g. production "anthropic,gateway"): any other
 *                                 provider is a configuration error, so a local endpoint never serves real users
 *
 * A model reference is `provider:model`, e.g. `anthropic:claude-sonnet-5-5`, `gateway:anthropic/claude-sonnet-5.5`
 * or `openai-compatible:qwen3`.
 *
 * Credentials (never in code, never in chat):
 *   anthropic          ANTHROPIC_API_KEY
 *   gateway            AI_GATEWAY_API_KEY, or the Vercel project's OIDC token (read by the AI SDK itself)
 *   openai-compatible  AI_OPENAI_COMPATIBLE_BASE_URL, AI_OPENAI_COMPATIBLE_API_KEY
 *
 * Nothing is read at import or build time: `eve build` and `next build` need no provider and no key.
 */
export const modelProviders = ["anthropic", "gateway", "openai-compatible"] as const;
export type ModelProvider = (typeof modelProviders)[number];

/**
 * The kinds of work an agent asks a model for. `chat` is every eve turn (the conversation and text tutor), `assess`
 * is rubric scoring, `generate` is exercise generation, `review` is the review role's short card texts (the grammar
 * card of a persistent error).
 */
export const modelTasks = ["chat", "assess", "generate", "review"] as const;
export type ModelTask = (typeof modelTasks)[number];

/**
 * The default Claude model per task, as Anthropic API ids. The conversation runs on the small, fast model (PRD: costs
 * decide the margin), and so does generation; scoring needs more judgment. Override per environment
 * with AI_MODEL_DEFAULT or AI_MODEL_<TASK>.
 */
export const DEFAULT_CLAUDE_MODELS = {
  default: "claude-haiku-5-5",
  chat: "claude-haiku-5-5",
  assess: "claude-sonnet-5-5",
  // Shape work the code checks and generates again when it fails (exercise drafts, conversation scenarios, real
  // situations): the small model is enough, at a thirtieth of the cost.
  generate: "claude-haiku-5-5",
  // A few hundred tokens per card, written once per error code: the small model is enough, and the eval checks it.
  review: "claude-haiku-5-5",
} as const satisfies Record<ModelTask | "default", string>;

/** The default model reference when nothing is configured and no Anthropic key is set. */
export const DEFAULT_MODEL = `gateway:${toGatewayModelId(DEFAULT_CLAUDE_MODELS.default)}`;

/**
 * The context window told to eve for a Claude model, directly or through the Gateway. Current Claude models serve 1M
 * tokens; eve compacts a session as it nears the window (90% by default), so a smaller number keeps every turn's
 * input, and its cost, small. 90,000 keeps a chat turn under 100,000 input tokens, above which Haiku 5.5 bills five
 * times its price (long-context rate card).
 */
export const CLAUDE_CONTEXT_WINDOW = 90_000;

export const providerChoices = ["auto", "anthropic", "gateway"] as const;
export type ProviderChoice = (typeof providerChoices)[number];

export type ModelRef = { provider: ModelProvider; modelId: string };

export type BudgetConfig = {
  /** USD per calendar month (UTC) of estimated Anthropic spend; undefined means no cap in the app. */
  anthropicMonthlyUsd?: number;
  /** Share of the budget at which a warning is logged, 0–1. */
  warnAt: number;
};

export type ModelConfig = {
  models: Partial<Record<ModelTask | "default", ModelRef>>;
  /** Speech-to-text, separate from the language models: optional, no default. */
  transcription?: ModelRef;
  contextWindows: Partial<Record<ModelTask | "default", number>>;
  allowedProviders?: ModelProvider[];
  /** The route a failed or over-budget Anthropic call takes; undefined when there is none. */
  fallback?: "gateway";
  budget: BudgetConfig;
  anthropic: { apiKey?: string };
  openAICompatible: { baseURL?: string; apiKey?: string };
};

export class ModelConfigError extends Error {
  override name = "ModelConfigError";
}

const nonEmpty = (value: string | undefined) => (value && value.trim() !== "" ? value.trim() : undefined);
const providerSchema = z.enum(modelProviders);

function parseProvider(name: string, raw: string): ModelProvider {
  const parsed = providerSchema.safeParse(raw);
  if (!parsed.success) throw new ModelConfigError(`${name}: "${raw}" is not one of ${modelProviders.join(", ")}`);
  return parsed.data;
}

/** `provider:model`. Only a known provider counts as a prefix, so the model id keeps any colon of its own. */
export function parseModelRef(name: string, raw: string): ModelRef {
  const colon = raw.indexOf(":");
  if (colon <= 0) throw new ModelConfigError(`${name}: "${raw}" names no provider; write "provider:model"`);
  const provider = parseProvider(name, raw.slice(0, colon));
  const modelId = raw.slice(colon + 1).trim();
  if (!modelId) throw new ModelConfigError(`${name}: "${raw}" names no model`);
  return { provider, modelId };
}

/** Whether a model reference is a Claude model, on Anthropic or through the Gateway: effort and caching apply. */
export function isClaude(ref: ModelRef): boolean {
  if (ref.provider === "anthropic") return true;
  return ref.provider === "gateway" && ref.modelId.startsWith("anthropic/");
}

/**
 * Anthropic API id → AI Gateway id: `claude-sonnet-5-5` → `anthropic/claude-sonnet-5.5`. The Gateway writes the
 * version with a dot; an id without a minor version (`claude-opus-5`) only gains the prefix.
 */
export function toGatewayModelId(anthropicId: string): string {
  return `anthropic/${anthropicId.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`;
}

/** AI Gateway id → Anthropic API id, or undefined for a model Anthropic does not serve. */
export function toAnthropicModelId(gatewayId: string): string | undefined {
  if (!gatewayId.startsWith("anthropic/")) return undefined;
  return gatewayId.slice("anthropic/".length).replace(/-(\d+)\.(\d+)$/, "-$1-$2");
}

function parseTokens(name: string, raw: string | undefined): number | undefined {
  const value = nonEmpty(raw);
  if (!value) return undefined;
  const tokens = Number(value.replaceAll("_", ""));
  if (!Number.isInteger(tokens) || tokens <= 0) throw new ModelConfigError(`${name} must be a positive integer`);
  return tokens;
}

function parseNumber(name: string, raw: string | undefined, { max }: { max?: number } = {}): number | undefined {
  const value = nonEmpty(raw);
  if (!value) return undefined;
  const n = Number(value.replaceAll("_", ""));
  if (!Number.isFinite(n) || n <= 0 || (max !== undefined && n > max)) {
    throw new ModelConfigError(`${name} must be a number above 0${max !== undefined ? ` and at most ${max}` : ""}`);
  }
  return n;
}

function parseChoice<T extends string>(name: string, raw: string | undefined, choices: readonly T[], fallback: T): T {
  const value = nonEmpty(raw)?.toLowerCase();
  if (!value) return fallback;
  if (!(choices as readonly string[]).includes(value)) {
    throw new ModelConfigError(`${name}: "${value}" is not one of ${choices.join(", ")}`);
  }
  return value as T;
}

const envKey = (task: string) => task.toUpperCase();

/** The provider the default Claude models run on. */
export function defaultProvider(env: Record<string, string | undefined>): "anthropic" | "gateway" {
  const choice = parseChoice("AI_PROVIDER", env.AI_PROVIDER, providerChoices, "auto");
  if (choice === "anthropic" && !nonEmpty(env.ANTHROPIC_API_KEY)) {
    throw new ModelConfigError("AI_PROVIDER is anthropic but ANTHROPIC_API_KEY is not set");
  }
  if (choice !== "auto") return choice;
  return nonEmpty(env.ANTHROPIC_API_KEY) ? "anthropic" : "gateway";
}

function defaultRef(provider: "anthropic" | "gateway", anthropicId: string): ModelRef {
  return { provider, modelId: provider === "anthropic" ? anthropicId : toGatewayModelId(anthropicId) };
}

/**
 * The monthly Anthropic budget alone (AI_ANTHROPIC_MONTHLY_BUDGET_USD, AI_BUDGET_WARN_AT), for pages and jobs that
 * show spend against it without building a model router.
 */
export function readBudgetConfig(env: Record<string, string | undefined> = process.env): BudgetConfig {
  const anthropicMonthlyUsd = parseNumber("AI_ANTHROPIC_MONTHLY_BUDGET_USD", env.AI_ANTHROPIC_MONTHLY_BUDGET_USD);
  const warnAt = parseNumber("AI_BUDGET_WARN_AT", env.AI_BUDGET_WARN_AT, { max: 1 }) ?? 0.8;
  return { ...(anthropicMonthlyUsd ? { anthropicMonthlyUsd } : {}), warnAt };
}

/** Dollars for one euro when AI_USD_PER_EUR is not set: the rate between the spend ledger and the AI project's cap. */
export const DEFAULT_USD_PER_EUR = 1.15;

/** AI_USD_PER_EUR (dollars for one euro), or the default. A value that is not a number above 0 is a configuration error. */
export function readUsdPerEur(env: Record<string, string | undefined> = process.env): number {
  return parseNumber("AI_USD_PER_EUR", env.AI_USD_PER_EUR) ?? DEFAULT_USD_PER_EUR;
}

/** An amount in euros as dollars at the given rate (dollars for one euro), rounded to a millionth of a dollar. */
export function eurosToUsd(eur: number, usdPerEur: number = readUsdPerEur()): number {
  return Math.round(eur * usdPerEur * 1_000_000) / 1_000_000;
}

/** An amount in dollars (the ledger's unit) as euros at the given rate (dollars for one euro), unrounded. */
export function usdToEuros(usd: number, usdPerEur: number = readUsdPerEur()): number {
  return usd / usdPerEur;
}

export function readModelConfig(env: Record<string, string | undefined> = process.env): ModelConfig {
  const provider = defaultProvider(env);
  const explicitDefault = nonEmpty(env.AI_MODEL_DEFAULT);
  const models: ModelConfig["models"] = {
    default: explicitDefault
      ? parseModelRef("AI_MODEL_DEFAULT", explicitDefault)
      : defaultRef(provider, DEFAULT_CLAUDE_MODELS.default),
  };
  const contextWindows: ModelConfig["contextWindows"] = {};
  const defaultWindow = parseTokens("AI_CONTEXT_WINDOW_DEFAULT", env.AI_CONTEXT_WINDOW_DEFAULT);
  if (defaultWindow) contextWindows.default = defaultWindow;
  for (const task of modelTasks) {
    const modelName = `AI_MODEL_${envKey(task)}`;
    const raw = nonEmpty(env[modelName]);
    if (raw) models[task] = parseModelRef(modelName, raw);
    // A task's own Claude default applies only when the default model is not pinned either.
    else if (!explicitDefault) models[task] = defaultRef(provider, DEFAULT_CLAUDE_MODELS[task]);
    const windowName = `AI_CONTEXT_WINDOW_${envKey(task)}`;
    const window = parseTokens(windowName, env[windowName]);
    if (window) contextWindows[task] = window;
  }
  const transcribeRaw = nonEmpty(env.AI_MODEL_TRANSCRIBE);
  const transcription = transcribeRaw ? parseModelRef("AI_MODEL_TRANSCRIBE", transcribeRaw) : undefined;
  if (transcription && transcription.provider !== "gateway") {
    throw new ModelConfigError("AI_MODEL_TRANSCRIBE: only gateway transcription models are supported");
  }
  const allowedRaw = nonEmpty(env.AI_PROVIDERS_ALLOWED);
  const allowedProviders = allowedRaw
    ?.split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => parseProvider("AI_PROVIDERS_ALLOWED", p));
  const fallbackChoice = parseChoice("AI_FALLBACK", env.AI_FALLBACK, ["gateway", "none"] as const, "gateway");
  const fallback =
    fallbackChoice === "gateway" && (!allowedProviders || allowedProviders.includes("gateway"))
      ? ("gateway" as const)
      : undefined;
  if (allowedProviders) {
    for (const [slot, ref] of Object.entries({ ...models, ...(transcription ? { transcribe: transcription } : {}) })) {
      if (ref && !allowedProviders.includes(ref.provider)) {
        throw new ModelConfigError(
          `AI_MODEL_${envKey(slot)}: provider "${ref.provider}" is not in AI_PROVIDERS_ALLOWED (${allowedRaw})`,
        );
      }
    }
  }
  const budget = readBudgetConfig(env);
  return {
    models,
    ...(transcription ? { transcription } : {}),
    contextWindows,
    ...(allowedProviders ? { allowedProviders } : {}),
    ...(fallback ? { fallback } : {}),
    budget,
    anthropic: { apiKey: nonEmpty(env.ANTHROPIC_API_KEY) },
    openAICompatible: {
      baseURL: nonEmpty(env.AI_OPENAI_COMPATIBLE_BASE_URL),
      apiKey: nonEmpty(env.AI_OPENAI_COMPATIBLE_API_KEY),
    },
  };
}
