import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { generateText, simulateReadableStream, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { guardedModel, type OutputGuard, promptText } from "../src/guard.ts";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
};
const finish = { type: "finish", finishReason: { unified: "stop", raw: "end_turn" }, usage } as const;

// Refuses any answer that contains "SECRET"; remembers the prompt it saw.
const seen: string[] = [];
const guard: OutputGuard = (output, prompt) => {
  seen.push(prompt);
  return output.includes("SECRET") ? "refused" : null;
};

const streaming = (chunks: LanguageModelV4StreamPart[]) =>
  new MockLanguageModelV4({ doStream: async () => ({ stream: simulateReadableStream({ chunks }) }) });

const textStream = (deltas: string[]): LanguageModelV4StreamPart[] => [
  { type: "reasoning-start", id: "r" },
  { type: "reasoning-delta", id: "r", delta: "thinking about SECRET" },
  { type: "reasoning-end", id: "r" },
  { type: "text-start", id: "t" },
  ...deltas.map((delta) => ({ type: "text-delta" as const, id: "t", delta })),
  { type: "text-end", id: "t" },
  finish,
];

describe("guarded model", () => {
  it("lets a clean answer through, streamed or not", async () => {
    const generated = guardedModel(
      new MockLanguageModelV4({
        doGenerate: {
          content: [{ type: "text", text: "fine" }],
          finishReason: finish.finishReason,
          usage,
          warnings: [],
        },
      }),
      guard,
    );
    expect((await generateText({ model: generated, system: "rules", prompt: "hi" })).text).toBe("fine");
    expect(seen.at(-1)).toBe("rules\nhi");

    const streamed = streamText({ model: guardedModel(streaming(textStream(["fi", "ne"])), guard), prompt: "hi" });
    expect(await streamed.text).toBe("fine");
  });

  it("replaces an answer the guard refuses, even when the forbidden text is split across chunks", async () => {
    const generated = guardedModel(
      new MockLanguageModelV4({
        doGenerate: {
          content: [
            { type: "reasoning", text: "SECRET" },
            { type: "text", text: "here is the SECRET" },
          ],
          finishReason: finish.finishReason,
          usage,
          warnings: [],
        },
      }),
      guard,
    );
    const out = await generateText({ model: generated, prompt: "hi" });
    expect(out.text).toBe("refused");
    expect(out.reasoningText).toBeUndefined();

    const streamed = streamText({
      model: guardedModel(streaming(textStream(["here is the SEC", "RET"])), guard),
      prompt: "hi",
    });
    const parts: string[] = [];
    for await (const part of streamed.fullStream) {
      if (part.type === "text-delta") parts.push(part.text);
      if (part.type === "reasoning-delta") parts.push(`reasoning:${part.text}`);
    }
    expect(parts).toEqual(["refused"]);
  });

  it("ends a refused step as a plain answer: framing first, no tool call, finish reason stop", async () => {
    const model = guardedModel(
      streaming([
        { type: "stream-start", warnings: [] },
        { type: "response-metadata", id: "resp-1" },
        ...textStream(["the SECRET"]).slice(0, -1),
        { type: "tool-call", toolCallId: "c1", toolName: "give_hint", input: "{}" },
        { ...finish, finishReason: { unified: "tool-calls", raw: "tool_use" } },
      ]),
      guard,
    );
    const { stream } = await model.doStream({ prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }] });
    const types: string[] = [];
    let reason = "";
    for await (const part of stream as unknown as AsyncIterable<LanguageModelV4StreamPart>) {
      types.push(part.type);
      if (part.type === "finish") reason = part.finishReason.unified;
    }
    expect(types).toEqual(["stream-start", "response-metadata", "text-start", "text-delta", "text-end", "finish"]);
    expect(reason).toBe("stop");
  });

  it("reads system and user text from the prompt, never the assistant's own turns", () => {
    expect(
      promptText([
        { role: "system", content: "rules" },
        { role: "user", content: [{ type: "text", text: "on item ex-p1-01 (" }] },
        { role: "assistant", content: [{ type: "text", text: "earlier answer" }] },
      ]),
    ).toBe("rules\non item ex-p1-01 (");
  });
});
