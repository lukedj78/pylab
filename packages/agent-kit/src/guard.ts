import type {
  LanguageModelV4,
  LanguageModelV4Content,
  LanguageModelV4Prompt,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import { gateway, type LanguageModel, wrapLanguageModel } from "ai";

/**
 * Reads a model's whole answer before anyone sees it. Gets the answer's text and the text of the prompt (system and
 * user messages, the turn's context included); returns the text to send instead, or null to let the answer through.
 * It may be asynchronous: the tutor's guard reads the curriculum from the database first.
 */
export type OutputGuard = (output: string, prompt: string) => string | null | Promise<string | null>;

/** A step the guard ended: a plain answer, no tool call to follow. */
const STOP = { unified: "stop", raw: "guarded" } as const;

/** Stream parts that frame the answer rather than carry it. */
const FRAMING = new Set<LanguageModelV4StreamPart["type"]>(["stream-start", "response-metadata"]);

/** The text the model was given: system instructions, user messages and their context, in order. */
export function promptText(prompt: LanguageModelV4Prompt): string {
  return prompt
    .flatMap((message) => {
      if (message.role === "system") return [message.content];
      if (message.role === "user") return message.content.flatMap((part) => (part.type === "text" ? [part.text] : []));
      return [];
    })
    .join("\n");
}

const textOf = (content: readonly LanguageModelV4Content[]) =>
  content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("");

/**
 * Wraps a model so its text answers pass the guard on the server before they leave it. A streamed answer is held
 * back until the model finishes, then sent whole: either as written, or, when the guard objects, as the guard's text
 * alone. A refused step loses its reasoning (it can hold the same thing) and any tool call with it — Claude's signed
 * thinking must stay with its tool call — and ends as a plain answer. Each model call is checked on its own; reasoning
 * is not checked (the tutor panel never shows it, and the model is never given a solution).
 */
export function guardedModel(model: LanguageModel, guard: OutputGuard): LanguageModelV4 {
  return wrapLanguageModel({
    // A Gateway id (a string) becomes the same Gateway model, so it can be wrapped.
    model: typeof model === "string" ? gateway(model) : (model as LanguageModelV4),
    middleware: {
      specificationVersion: "v4",
      async wrapGenerate({ doGenerate, params }) {
        const result = await doGenerate();
        const replacement = await guard(textOf(result.content), promptText(params.prompt));
        if (replacement === null) return result;
        return { ...result, content: [{ type: "text", text: replacement }], finishReason: STOP };
      },
      async wrapStream({ doStream, params }) {
        const { stream, ...rest } = await doStream();
        const held: LanguageModelV4StreamPart[] = [];
        const prompt = promptText(params.prompt);
        const release = async (controller: TransformStreamDefaultController<LanguageModelV4StreamPart>) => {
          const text = held.flatMap((part) => (part.type === "text-delta" ? [part.delta] : [])).join("");
          const replacement = text ? await guard(text, prompt) : null;
          if (replacement === null) {
            for (const part of held) controller.enqueue(part);
          } else {
            // Only the stream's own framing survives (stream-start, response metadata), in order; the answer, its
            // reasoning, raw chunks and any tool call go, so the step ends here with the replacement.
            for (const part of held) if (FRAMING.has(part.type)) controller.enqueue(part);
            const id = "guarded";
            controller.enqueue({ type: "text-start", id });
            controller.enqueue({ type: "text-delta", id, delta: replacement });
            controller.enqueue({ type: "text-end", id });
          }
          held.length = 0;
          return replacement !== null;
        };
        return {
          ...rest,
          stream: stream.pipeThrough(
            new TransformStream<LanguageModelV4StreamPart, LanguageModelV4StreamPart>({
              async transform(part, controller) {
                if (part.type === "finish" || part.type === "error") {
                  const replaced = await release(controller);
                  controller.enqueue(replaced && part.type === "finish" ? { ...part, finishReason: STOP } : part);
                  return;
                }
                held.push(part);
              },
              async flush(controller) {
                await release(controller);
              },
            }),
          ),
        };
      },
    },
  });
}
