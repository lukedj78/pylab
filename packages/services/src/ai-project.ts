import {
  type AiCallSettings,
  aiCall,
  CLAUDE_PRICES,
  estimateCostUsd,
  type ModelRef,
  type ModelRouter,
  toAnthropicModelId,
} from "@pylab/agent-kit";
import { type AiProjectRequest, type AiResponse, aiProjectRequestSchema } from "@pylab/contracts";
import { aiProjectCallRepository, type Db, getDb } from "@pylab/db";
import { APICallError, generateText, jsonSchema, type ModelMessage, NoObjectGeneratedError, Output, tool } from "ai";
import { AI_PROJECT_RUN_SHARE, readAiProjectToken } from "./ai-project-token.ts";
import { aiProjectCapUsd } from "./ai-spend.ts";
import { aiProjectOpen } from "./exam.ts";

/**
 * The real model of the AI exam's final project (#20, PRD Decisions 2 and 8): the only call of the "Python for AI"
 * track that costs. The learner's program runs in the server sandbox, whose network reaches one host, PyLab; there
 * `pylab_ai` posts each request to `/api/ai-project/complete` with a token signed here, valid for one run of one attempt
 * and only while the project is not handed in. This module checks the token, holds the call's highest possible cost
 * against the attempt's cap (the admin's setting, #236) before the call goes out, calls the model on the `ai_project`
 * purpose (one `[ai-spend]` line per call, through the metered model), and settles the real cost. The provider's key
 * never leaves the server; past the cap the call is refused; when the provider fails, nothing is charged and no
 * answer is made up.
 */

/** One call to the provider waits at most this long; past it the call failed and costs nothing. */
export const AI_PROJECT_CALL_TIMEOUT_MS = 45_000;

/** Requests above this size are refused: with the bounds of `aiProjectRequestSchema`, a call's highest cost is small. */
const MAX_REQUEST_BYTES = 64_000;
/** Tokens the provider adds around a request (roles, tool and schema framing): counted on top of its bytes. */
const FRAMING_TOKENS = 1_000;

/** Why the endpoint answers without a model reply; `status` is the HTTP status `pylab_ai` reads. */
export class AiProjectError extends Error {
  override name = "AiProjectError";
  constructor(
    readonly code: "unauthorized" | "bad_request" | "cap_reached" | "unavailable" | "refused_by_model",
    readonly status: 400 | 401 | 402 | 503,
    message: string,
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The call.

/** USD per million tokens, in and out. */
type Price = { input: number; output: number };

/** The price a call is held and settled at: the model's own, or the dearest known when its price is not known. */
export function priceOf(ref: ModelRef): Price {
  const id = ref.provider === "gateway" ? toAnthropicModelId(ref.modelId) : ref.modelId;
  const known = id ? CLAUDE_PRICES[id] : undefined;
  if (known) return { input: known.input, output: known.output };
  const all = Object.values(CLAUDE_PRICES);
  return { input: Math.max(...all.map((p) => p.input)), output: Math.max(...all.map((p) => p.output)) };
}

/**
 * The most a request can cost: every byte of it as a token (a token is never less than a byte), the framing, and the
 * whole output budget (thinking included) at the output price.
 */
export function highestCostUsd(request: AiProjectRequest, price: Price, maxOutputTokens: number): number {
  const bytes = Buffer.byteLength(JSON.stringify(request), "utf8");
  return ((bytes + FRAMING_TOKENS) * price.input + maxOutputTokens * price.output) / 1_000_000;
}

/** What the model answered, with what it used; `costUsd` when the caller knows it (a fake provider in tests). */
export type AiProjectModelReply = {
  model: string;
  text: string;
  data: unknown;
  toolCalls: { id: string; name: string; arguments: Record<string, unknown> }[];
  usage: { inputTokens: number; outputTokens: number };
  costUsd?: number;
};

/** The model as the endpoint calls it; tests pass a fake provider that bills. */
export type AiProjectModel = {
  /** The model, its output budget and the price it is held at. */
  readonly ref: ModelRef;
  readonly maxOutputTokens: number;
  call(request: AiProjectRequest, userId: string, signal: AbortSignal): Promise<AiProjectModelReply>;
};

const SYSTEM =
  "You are the model a learner's Python program calls in the final project of PyLab's 'Python for AI' exam. Answer the program's request as asked, briefly. When a JSON Schema is given, answer with JSON that follows it.";

function modelMessages(request: AiProjectRequest): ModelMessage[] {
  return request.messages.map((message): ModelMessage => {
    switch (message.role) {
      case "system":
      case "user":
        return { role: message.role, content: message.content };
      case "assistant":
        return message.tool_calls?.length
          ? {
              role: "assistant",
              content: [
                ...(message.content ? [{ type: "text" as const, text: message.content }] : []),
                ...message.tool_calls.map((call) => ({
                  type: "tool-call" as const,
                  toolCallId: call.id,
                  toolName: call.name,
                  input: call.arguments,
                })),
              ],
            }
          : { role: "assistant", content: message.content };
      case "tool":
        return {
          role: "tool",
          content: [
            {
              type: "tool-result",
              toolCallId: message.tool_call_id,
              toolName: message.name,
              output: { type: "text", value: message.content },
            },
          ],
        };
      default:
        throw new Error("unknown message role");
    }
  });
}

/** The real model: the ModelRouter's `chat` model on the `ai_project` purpose (Haiku at low effort by default). */
export function routerAiProjectModel(
  settings: AiCallSettings = aiCall("ai_project"),
  options: { router?: ModelRouter } = {},
): AiProjectModel {
  return {
    ref: settings.ref,
    maxOutputTokens: settings.maxOutputTokens,
    async call(request, userId, signal) {
      // Built again for the learner, so the spend ledger's line names whose project it is.
      const call = aiCall("ai_project", { userId, ...options });
      const tools = Object.fromEntries(
        (request.tools ?? []).map((spec) => [
          spec.name,
          tool({
            description: spec.description || spec.name,
            inputSchema: jsonSchema({
              type: "object",
              properties: Object.fromEntries(spec.parameters.map((name) => [name, {}])),
              required: spec.parameters,
            }),
          }),
        ]),
      );
      const common = {
        model: call.model,
        maxOutputTokens: call.maxOutputTokens,
        providerOptions: call.providerOptions,
        instructions: call.system(SYSTEM),
        messages: modelMessages(request),
        // A learner's program may open with its own system message (pylab_ai's `system=`): the SDK refuses one inside
        // `messages` unless told otherwise, and every such call would have failed as an outage.
        allowSystemInMessages: true,
        maxRetries: 0,
        abortSignal: signal,
        ...(Object.keys(tools).length ? { tools } : {}),
      };
      try {
        const result = request.schema
          ? await generateText({
              ...common,
              output: Output.object({ schema: jsonSchema(request.schema as Parameters<typeof jsonSchema>[0]) }),
            })
          : await generateText(common);
        const toolCalls = result.toolCalls.map((call) => ({
          id: call.toolCallId,
          name: call.toolName,
          arguments: (call.input ?? {}) as Record<string, unknown>,
        }));
        let data: unknown = null;
        if (request.schema && toolCalls.length === 0) {
          try {
            data = result.output;
          } catch {
            data = null;
          }
        }
        return {
          model: call.ref.modelId,
          text: result.text,
          data,
          toolCalls,
          usage: { inputTokens: result.usage.inputTokens ?? 0, outputTokens: result.usage.outputTokens ?? 0 },
        };
      } catch (error) {
        // An answer that is not JSON of the schema is still an answer, and was billed: pylab_ai says it does not follow.
        if (NoObjectGeneratedError.isInstance(error)) {
          return {
            model: call.ref.modelId,
            text: error.text ?? "",
            data: null,
            toolCalls: [],
            usage: { inputTokens: error.usage?.inputTokens ?? 0, outputTokens: error.usage?.outputTokens ?? 0 },
          };
        }
        throw error;
      }
    },
  };
}

let g: { model?: AiProjectModel } = {};

/** The model the endpoint uses unless one is passed: built on first use. */
function defaultModel(): AiProjectModel {
  if (!g.model) g.model = routerAiProjectModel();
  return g.model;
}

/** For tests: replace (or forget, with undefined) the endpoint's model. */
export function setAiProjectModel(model: AiProjectModel | undefined) {
  g = { ...(model ? { model } : {}) };
}

export type AiProjectCallOptions = {
  db?: Db;
  now?: Date;
  model?: AiProjectModel;
  env?: Record<string, string | undefined>;
  log?: Pick<Console, "error" | "warn">;
};

/**
 * One call of a learner's program to the real model (`POST /api/ai-project/complete`). Refused (`unauthorized`) for
 * a token that is forged, expired, of an attempt that ended or a project already handed in; `cap_reached` when the
 * call's highest cost would take the attempt past its cap (a Run past its share of it); `unavailable` when the
 * provider does not answer, with the hold freed. Every call that goes out is recorded, settled at its real cost.
 */
export async function completeAiProjectCall(
  token: string,
  body: unknown,
  options: AiProjectCallOptions = {},
): Promise<AiResponse> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const log = options.log ?? console;
  const claims = readAiProjectToken(token, now, options.env);
  if (!claims) throw new AiProjectError("unauthorized", 401, "the token is not valid");
  // The attempt must be the AI exam's, still open, at its project, and the project not handed in yet.
  if (!(await aiProjectOpen({ userId: claims.userId }, claims.attemptId, { db, phase: claims.phase, now }))) {
    throw new AiProjectError("unauthorized", 401, "the attempt's project is not open");
  }

  const parsed = aiProjectRequestSchema.safeParse(body);
  if (!parsed.success || Buffer.byteLength(JSON.stringify(parsed.data), "utf8") > MAX_REQUEST_BYTES) {
    throw new AiProjectError("bad_request", 400, "the request is not one pylab_ai sends, or is too large");
  }
  const request = parsed.data;
  const model = options.model ?? defaultModel();
  const reservedUsd = highestCostUsd(request, priceOf(model.ref), model.maxOutputTokens);
  const capUsd = await aiProjectCapUsd(db);
  const limitUsd = claims.phase === "run" ? capUsd * AI_PROJECT_RUN_SHARE : capUsd;
  const hold = await aiProjectCallRepository.reserve(db, claims.userId, {
    attemptId: claims.attemptId,
    runId: claims.runId,
    reservedUsd,
    capUsd: limitUsd,
  });
  if (hold.kind === "refused") throw new AiProjectError("cap_reached", 402, "the attempt's spend cap is reached");

  let reply: AiProjectModelReply;
  try {
    reply = await model.call(request, claims.userId, AbortSignal.timeout(AI_PROJECT_CALL_TIMEOUT_MS));
  } catch (error) {
    // The provider refused the request itself (a schema it cannot follow): the program's own mistake, so it is no
    // outage: nothing charged, the learner's program gets the error, and the hand-in is graded as it ran.
    const status = APICallError.isInstance(error) ? error.statusCode : undefined;
    if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      await aiProjectCallRepository.fail(db, claims.userId, hold.callId, "rejected");
      throw new AiProjectError("refused_by_model", 400, "the model service refused this request");
    }
    await aiProjectCallRepository.fail(db, claims.userId, hold.callId);
    log.error(`[ai-project] the model did not answer (${error instanceof Error ? error.name : "error"})`);
    throw new AiProjectError("unavailable", 503, "the model service did not answer");
  }

  const price = priceOf(model.ref);
  const computed =
    reply.costUsd ??
    estimateCostUsd(
      model.ref.provider === "gateway" ? (toAnthropicModelId(model.ref.modelId) ?? "") : model.ref.modelId,
      {
        inputTokens: reply.usage.inputTokens,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: reply.usage.outputTokens,
      },
    ) ??
    (reply.usage.inputTokens * price.input + reply.usage.outputTokens * price.output) / 1_000_000;
  if (computed > reservedUsd) {
    log.warn(`[ai-project] a call cost more than it held (${computed} > ${reservedUsd}): counted at the hold`);
  }
  const costUsd = Math.min(computed, reservedUsd);
  await aiProjectCallRepository.settle(db, claims.userId, hold.callId, {
    costUsd,
    inputTokens: reply.usage.inputTokens,
    outputTokens: reply.usage.outputTokens,
  });
  return {
    model: reply.model,
    text: reply.text,
    data: (reply.data ?? null) as AiResponse["data"],
    toolCalls: reply.toolCalls.map((call) => ({
      id: call.id.slice(0, 64),
      name: call.name,
      arguments: call.arguments as AiResponse["toolCalls"][number]["arguments"],
    })),
    stopReason: reply.toolCalls.length > 0 ? "tool_use" : "end_turn",
    usage: { inputTokens: reply.usage.inputTokens, outputTokens: reply.usage.outputTokens, costUsd },
  };
}
