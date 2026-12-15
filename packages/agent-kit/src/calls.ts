import type { SystemModelMessage } from "ai";
import { isClaude, ModelConfigError, type ModelRef, type ModelTask } from "./config.ts";
import { getModelRouter, type ModelHandle, type ModelRouter } from "./router.ts";
import { userRefOf } from "./spend.ts";

/**
 * Every kind of model call PyLab makes, with the task whose model serves it and how hard the model thinks (PRD §Costi
 * AI). The correctness of code is never a model call: the tests in the sandbox decide it. Models only explain, hint,
 * draft exercises (whose reference solution must then pass its tests) and review the open part of a final project.
 *
 * Effort is the thinking depth of Claude's adaptive thinking (`output_config.effort`). Thinking is billed as output,
 * so each purpose takes the lowest effort that keeps the result good.
 *
 * `cacheSystem` marks the system prompt for Anthropic's prompt cache (5 minutes): only where the same long system
 * prompt is sent again within minutes. `maxOutputTokens` bounds a runaway answer (thinking included).
 *
 * AI_EFFORT_<PURPOSE> (e.g. AI_EFFORT_HINT=medium) changes one purpose's effort per environment, so a change can be
 * undone without a release.
 */
export const efforts = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof efforts)[number];

export type AiCallProfile = {
  task: ModelTask;
  effort: Effort;
  cacheSystem: boolean;
  maxOutputTokens: number;
};

export const AI_CALLS = {
  /** The tutor chat: every turn of the conversation, on the `chat` model (Haiku by default). */
  chat_turn: { task: "chat", effort: "low", cacheSystem: false, maxOutputTokens: 8_000 },
  /** A graduated hint on a practice exercise: never the solution (PRD §Tabella di autorità). */
  hint: { task: "chat", effort: "low", cacheSystem: true, maxOutputTokens: 4_000 },
  /**
   * The third hint on an exercise: the learner is still stuck after two, so this one thinks harder (issue #55). Only
   * the hard cases pay more; it counts as one tutor message like any hint.
   */
  hint_escalated: { task: "chat", effort: "medium", cacheSystem: true, maxOutputTokens: 6_000 },
  /** A traceback explained in the learner's language, at their level. */
  traceback_explain: { task: "chat", effort: "low", cacheSystem: true, maxOutputTokens: 4_000 },
  /** A traceback explained after two hints on the same exercise: the learner is stuck, so a deeper look (#55). */
  traceback_explain_escalated: { task: "chat", effort: "medium", cacheSystem: true, maxOutputTokens: 6_000 },
  /** One exercise draft with tests and a reference solution; used only after the solution passes its tests. */
  exercise_draft: { task: "generate", effort: "medium", cacheSystem: false, maxOutputTokens: 16_000 },
  /** The rubric on readability and structure of a P4–P5 final project (two runs, a third if they disagree). */
  code_review: { task: "assess", effort: "medium", cacheSystem: true, maxOutputTokens: 16_000 },
  /** The rubric of the P4–P5 final project, the review with most at stake: a higher effort (#55). */
  code_review_final: { task: "assess", effort: "high", cacheSystem: true, maxOutputTokens: 16_000 },
  /**
   * The learner's own call to a real model in the final project of the AI track (#235): the only call of that track
   * that costs, capped per student and per attempt (PRD Decisions 8; the cap is an admin setting, #236). Small on purpose.
   */
  ai_project: { task: "chat", effort: "low", cacheSystem: false, maxOutputTokens: 2_000 },
} as const satisfies Record<string, AiCallProfile>;

export type AiPurpose = keyof typeof AI_CALLS;
export const aiPurposes = Object.keys(AI_CALLS) as AiPurpose[];

/** The effort of a purpose: AI_EFFORT_<PURPOSE> when set, else the table above. */
export function effortOf(purpose: AiPurpose, env: Record<string, string | undefined> = process.env): Effort {
  const name = `AI_EFFORT_${purpose.toUpperCase()}`;
  const raw = env[name]?.trim().toLowerCase();
  if (!raw) return AI_CALLS[purpose].effort;
  if (!(efforts as readonly string[]).includes(raw)) {
    throw new ModelConfigError(`${name}: "${raw}" is not one of ${efforts.join(", ")}`);
  }
  return raw as Effort;
}

/** What the spend ledger learns about a call: its purpose and, with a user and a secret, a reference to them. */
function spendTagOf(purpose: AiPurpose, options: AiCallOptions): { purpose: AiPurpose; userRef?: string } {
  const userRef = options.userId ? userRefOf(options.userId, options.env) : undefined;
  return { purpose, ...(userRef ? { userRef } : {}) };
}

const EPHEMERAL = { anthropic: { cacheControl: { type: "ephemeral" } } } as const;

export type AiCallSettings = {
  ref: ModelRef;
  model: ModelHandle;
  maxOutputTokens: number;
  /** `providerOptions.anthropic.effort`; empty for a model that is not Claude. Gateway forwards it to Anthropic. */
  providerOptions: { anthropic?: { effort: Effort }; pylab?: { purpose: AiPurpose; userRef?: string } };
  /** The system prompt as a message, marked for the prompt cache when the purpose asks for it and the model is Claude. */
  system: (content: string) => SystemModelMessage;
};

export type AiCallOptions = {
  router?: ModelRouter;
  env?: Record<string, string | undefined>;
  /** Who the call is for: the spend ledger records an irreversible reference to them, never the id. */
  userId?: string;
};

/**
 * The model and settings for one call, for `generateText`, e.g.
 *
 *   const call = aiCall("hint");
 *   generateText({ model: call.model, maxOutputTokens: call.maxOutputTokens, providerOptions: call.providerOptions,
 *     instructions: call.system(rules), prompt, output: Output.object({ schema }) });
 */
export function aiCall(purpose: AiPurpose, options: AiCallOptions = {}): AiCallSettings {
  const profile: AiCallProfile = AI_CALLS[purpose];
  const { ref, handle } = (options.router ?? getModelRouter()).resolve(profile.task);
  const claude = isClaude(ref);
  const cache = claude && profile.cacheSystem;
  const spendTag = spendTagOf(purpose, options);
  return {
    ref,
    model: handle,
    maxOutputTokens: profile.maxOutputTokens,
    // `pylab` is read by the metered model (the spend ledger), which strips it before the provider sees it. Only an
    // Anthropic handle is metered: for any other the key would reach the provider (the AI Gateway forwards every
    // option), so it is left out and such calls are recorded without a purpose.
    providerOptions: {
      ...(claude ? { anthropic: { effort: effortOf(purpose, options.env) } } : {}),
      ...(ref.provider === "anthropic" ? { pylab: spendTag } : {}),
    },
    system: (content) => ({ role: "system", content, ...(cache ? { providerOptions: EPHEMERAL } : {}) }),
  };
}

/**
 * The selection object eve's `defineDynamic` model accepts (`{ model, reasoning?, modelContextWindowTokens? }`, eve
 * 1.10.0 docs/agent-config.md §Choose the model dynamically and §Reasoning effort). Declared as a plain type to keep
 * eve out of this package. eve turns `reasoning` into Claude's effort, on Anthropic and through the Gateway.
 */
export type EveModelSelection = {
  model: ModelHandle;
  reasoning?: Exclude<Effort, "max">;
  modelContextWindowTokens?: number;
  /** eve passes `providerOptions` to every model call of the turn (eve 1.10.0 docs/agent-config.md, same section). */
  modelOptions?: { providerOptions: { pylab: { purpose: AiPurpose; userRef?: string } } };
};

/**
 * The model of an eve agent for one purpose. Its calls reach the spend ledger like `aiCall`'s: on an Anthropic handle
 * (the metered one), `providerOptions.pylab` carries the purpose and the reference to `userId`, and the metered model
 * strips it before the provider, or the Gateway fallback, sees the call. Any other handle gets nothing of ours.
 */
export function eveModelSelection(
  purpose: "chat_turn" | "code_review" | "code_review_final",
  options: AiCallOptions = {},
): EveModelSelection {
  const { ref, handle, contextWindowTokens } = (options.router ?? getModelRouter()).resolve(AI_CALLS[purpose].task);
  const effort = effortOf(purpose, options.env);
  return {
    model: handle,
    // eve accepts every level but "max"; the nearest it has is "xhigh".
    ...(isClaude(ref) ? { reasoning: effort === "max" ? "xhigh" : effort } : {}),
    ...(contextWindowTokens ? { modelContextWindowTokens: contextWindowTokens } : {}),
    ...(ref.provider === "anthropic"
      ? { modelOptions: { providerOptions: { pylab: spendTagOf(purpose, options) } } }
      : {}),
  };
}
