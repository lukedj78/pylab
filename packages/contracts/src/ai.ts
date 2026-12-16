import { z } from "zod";

/**
 * The model client of the "Python for AI" track (`pylab_ai`, #231). In the exercises of A2–A4 the model is simulated:
 * it answers from responses recorded in the exercise, so it costs nothing and always gives the same outcome (PRD
 * Decisions 8). The final project's real client (#235) answers in the same shape. This file is that shape: what a
 * response holds, and how an exercise records the responses the simulated model gives.
 *
 * The Python side (`packages/sandbox/src/harness/pylab_ai.py`) builds the response objects learners use, with
 * snake_case attributes; `Response.to_dict()` gives the JSON below, which a test checks against `aiResponseSchema`.
 */

/** A JSON value, as recorded responses and structured answers hold it. */
export const aiJsonValueSchema = z.json();
export type AiJsonValue = z.infer<typeof aiJsonValueSchema>;

/** A Python identifier: the name of a learner's function the model may ask to call. */
const toolName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/);

/** The simulated model's name, as `Response.model` reports it. */
export const AI_SIMULATED_MODEL = "pylab-sim";

/**
 * The fixed price table of the simulated model, in USD per million tokens (the spend ledger counts dollars): close to
 * a small real model, so A2 can teach what a call costs. Nothing is ever billed.
 */
export const AI_SIMULATED_PRICES = { inputPerMTokUsd: 1, outputPerMTokUsd: 5 } as const;

export const aiToolCallSchema = z.strictObject({
  /** `call_1`, `call_2`, … in the order of the run's calls: the same on every run of the same program. */
  id: z.string().min(1).max(64),
  name: toolName,
  arguments: z.record(z.string(), aiJsonValueSchema),
});
export type AiToolCall = z.infer<typeof aiToolCallSchema>;

export const aiUsageSchema = z.strictObject({
  inputTokens: z.number().int().min(0),
  outputTokens: z.number().int().min(0),
  /** Estimated from the price table; for the simulated model, an estimate of what a real call would cost. */
  costUsd: z.number().min(0),
});
export type AiUsage = z.infer<typeof aiUsageSchema>;

/** The answer to one `pylab_ai.complete(...)` call, simulated or real. */
export const aiResponseSchema = z.strictObject({
  model: z.string().min(1),
  /** The answer's text; the JSON of `data` when the request had a schema; empty when the model only calls tools. */
  text: z.string(),
  /** The structured answer, validated against the request's schema; null without a schema. */
  data: aiJsonValueSchema.nullable(),
  /** Functions of the learner the model asks to call, in order; empty unless the request offered tools. */
  toolCalls: z.array(aiToolCallSchema),
  stopReason: z.enum(["end_turn", "tool_use"]),
  usage: aiUsageSchema,
});
export type AiResponse = z.infer<typeof aiResponseSchema>;

/**
 * One recorded response of an exercise: the request it answers and what the simulated model says. The request is
 * matched on its last message: who wrote it, the words it contains and, for a tool result, which tool. The first
 * recording that matches answers; when none does, `pylab_ai` raises `NoRecordedResponse` and never makes one up.
 *
 * Recordings are part of the exercise's public content (the browser runs them with Pyodide), so they must not reveal
 * hidden tests or the solution: `aiRecordingLeaks` in @pylab/curriculum checks it.
 */
export const aiRecordingSchema = z.strictObject({
  match: z.strictObject({
    /** Who wrote the last message: the learner's prompt (`user`, the default) or a function's result (`tool`). */
    role: z.enum(["user", "tool"]).optional(),
    /** Words the last message must contain, case-insensitive. None: any message of that role. */
    contains: z.array(z.string().min(1).max(200)).max(10).optional(),
    /** With role `tool`: the function whose result it is. */
    tool: toolName.optional(),
  }),
  response: z
    .strictObject({
      text: z.string().max(10_000).optional(),
      /** The structured answer, checked against the learner's schema when the request has one. */
      data: aiJsonValueSchema.optional(),
      /** Functions the model asks to call; the recording answers only a request that offers all of them as tools. */
      toolCalls: z
        .array(z.strictObject({ name: toolName, arguments: z.record(z.string(), aiJsonValueSchema) }))
        .max(10)
        .optional(),
    })
    .refine((r) => r.text !== undefined || r.data !== undefined || (r.toolCalls?.length ?? 0) > 0, {
      message: "a recorded response needs text, data or tool calls",
    }),
});
export type AiRecording = z.infer<typeof aiRecordingSchema>;

/** The recorded responses of one exercise or example, in the order they are tried. */
export const aiRecordingsSchema = z.array(aiRecordingSchema).max(50);

/**
 * The request `pylab_ai` sends to PyLab's model endpoint in the AI exam's final project (#20): what one request may
 * carry, the bounds that keep a call's highest cost small and known before it goes out.
 */
const MAX_MESSAGES = 40;
const MAX_CONTENT = 20_000;

const aiProjectMessageSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("system"), content: z.string().max(MAX_CONTENT) }),
  z.object({ role: z.literal("user"), content: z.string().max(MAX_CONTENT) }),
  z.object({
    role: z.literal("assistant"),
    content: z.string().max(MAX_CONTENT),
    tool_calls: z
      .array(
        z.object({ id: z.string().min(1).max(64), name: toolName, arguments: z.record(z.string(), aiJsonValueSchema) }),
      )
      .max(10)
      .optional(),
  }),
  z.object({
    role: z.literal("tool"),
    content: z.string().max(MAX_CONTENT),
    tool_call_id: z.string().min(1).max(64),
    name: toolName,
  }),
]);

/** The request `pylab_ai` sends: the conversation, an optional JSON Schema, and the learner's functions. */
export const aiProjectRequestSchema = z.object({
  messages: z.array(aiProjectMessageSchema).min(1).max(MAX_MESSAGES),
  schema: z.record(z.string(), aiJsonValueSchema).nullable().optional(),
  tools: z
    .array(
      z.object({
        name: toolName,
        description: z.string().max(2_000),
        parameters: z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/)).max(20),
      }),
    )
    .max(10)
    .nullable()
    .optional(),
});
export type AiProjectRequest = z.infer<typeof aiProjectRequestSchema>;
