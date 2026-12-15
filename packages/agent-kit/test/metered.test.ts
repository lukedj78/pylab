import { APICallError, type LanguageModelV4GenerateResult } from "@ai-sdk/provider";
import { generateText, simulateReadableStream, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { meteredModel, shouldFallBack } from "../src/metered.ts";
import { MemorySpendLedger, type SpendEntry } from "../src/spend.ts";

const usage = (input: number, output: number) => ({
  inputTokens: { total: input, noCache: input, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: output, text: output, reasoning: 0 },
});

const result = (text: string): LanguageModelV4GenerateResult => ({
  content: [{ type: "text", text }],
  finishReason: { unified: "stop", raw: "end_turn" },
  usage: usage(1_000_000, 100_000),
  warnings: [],
});

const apiError = (statusCode: number, message = "error") =>
  new APICallError({ message, url: "https://api.anthropic.com/v1/messages", requestBodyValues: {}, statusCode });

const quiet = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

function setup(primaryGenerate: MockLanguageModelV4["doGenerate"], anthropicMonthlyUsd?: number) {
  const ledger = new MemorySpendLedger();
  const primaryModel = new MockLanguageModelV4({ modelId: "claude-sonnet-5-5", doGenerate: primaryGenerate });
  const fallbackModel = new MockLanguageModelV4({ modelId: "anthropic/claude-sonnet-5.5", doGenerate: result("gw") });
  const model = meteredModel({
    task: "assess",
    primary: { model: primaryModel, provider: "anthropic", modelId: "claude-sonnet-5-5" },
    fallback: { model: fallbackModel, provider: "gateway", modelId: "anthropic/claude-sonnet-5.5" },
    ledger: () => ledger,
    budget: { ...(anthropicMonthlyUsd ? { anthropicMonthlyUsd } : {}), warnAt: 0.8 },
    log: quiet,
  });
  return { ledger, model, fallbackModel };
}

describe("metered model", () => {
  it("records the kind of call and the reference to who asked, from the call's options", async () => {
    const entries: SpendEntry[] = [];
    const ledger = Object.assign(new MemorySpendLedger(), {
      record: (entry: SpendEntry) => void entries.push(entry),
    });
    const inner = new MockLanguageModelV4({ modelId: "claude-haiku-5-5", doGenerate: result("x") });
    const model = meteredModel({
      task: "chat",
      primary: {
        model: inner,
        provider: "anthropic",
        modelId: "claude-haiku-5-5",
      },
      ledger: () => ledger,
      budget: { warnAt: 0.8 },
      log: quiet,
    });
    await generateText({
      model,
      prompt: "hi",
      maxRetries: 0,
      providerOptions: { pylab: { purpose: "hint", userRef: "0123456789abcdef" } },
    });
    await generateText({ model, prompt: "hi", maxRetries: 0 });
    // The provider never sees the ledger's own options.
    expect(JSON.stringify(inner.doGenerateCalls.map((c) => c.providerOptions))).not.toContain("pylab");
    expect(entries[0]).toMatchObject({ task: "chat", purpose: "hint", userRef: "0123456789abcdef" });
    expect(entries[1]?.purpose).toBeUndefined();
    expect(entries[1]?.userRef).toBeUndefined();
    // The log line names the purpose and never the reference.
    expect(quiet.info.mock.calls.flat().join("\n")).toContain('"purpose":"hint"');
    expect(quiet.info.mock.calls.flat().join("\n")).not.toContain("0123456789abcdef");
  });

  it("records each Anthropic call with its estimated cost and task", async () => {
    const { ledger, model } = setup(async () => result("direct"));
    const { text } = await generateText({ model, prompt: "hi", maxRetries: 0 });
    expect(text).toBe("direct");
    const s = ledger.summary();
    expect(s.byProvider.anthropic).toBeCloseTo(3); // 1M in × $2 + 100K out × $10
    expect(s.byTask.assess).toBeCloseTo(3);
  });

  it("falls back to the Gateway when Anthropic is out of credit or rate limited", async () => {
    for (const error of [apiError(400, "Your credit balance is too low"), apiError(429), apiError(529)]) {
      const { ledger, model, fallbackModel } = setup(async () => {
        throw error;
      });
      const { text } = await generateText({ model, prompt: "hi", maxRetries: 0 });
      expect(text).toBe("gw");
      expect(fallbackModel.doGenerateCalls).toHaveLength(1);
      expect(ledger.summary().fallbackCalls).toBe(1);
      expect(ledger.monthToDate("anthropic")).toBe(0);
    }
  });

  it("does not fall back on a malformed request", async () => {
    const { model, fallbackModel } = setup(async () => {
      throw apiError(400, "messages: field required");
    });
    await expect(generateText({ model, prompt: "hi", maxRetries: 0 })).rejects.toThrow(/field required/);
    expect(fallbackModel.doGenerateCalls).toHaveLength(0);
  });

  it("goes to the Gateway once the monthly budget is spent, and warns once", async () => {
    const { ledger, model, fallbackModel } = setup(async () => result("direct"), 5);
    await generateText({ model, prompt: "1", maxRetries: 0 }); // $3 of $5: 60%, under the warning line
    expect(quiet.warn).not.toHaveBeenCalled();
    await generateText({ model, prompt: "2", maxRetries: 0 }); // $6: over budget
    expect(quiet.error).toHaveBeenCalledTimes(1);
    const { text } = await generateText({ model, prompt: "3", maxRetries: 0 });
    expect(text).toBe("gw");
    expect(fallbackModel.doGenerateCalls).toHaveLength(1);
    expect(ledger.monthToDate("anthropic")).toBeCloseTo(6);
  });

  it("records a streamed call when it finishes", async () => {
    const ledger = new MemorySpendLedger();
    const primary = new MockLanguageModelV4({
      modelId: "claude-haiku-5-5",
      doStream: {
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start", id: "t" },
            { type: "text-delta", id: "t", delta: "ciao" },
            { type: "text-end", id: "t" },
            { type: "finish", finishReason: { unified: "stop", raw: "end_turn" }, usage: usage(10_000, 1_000) },
          ],
        }),
      },
    });
    const model = meteredModel({
      task: "chat",
      primary: { model: primary, provider: "anthropic", modelId: "claude-haiku-5-5" },
      ledger: () => ledger,
      budget: { warnAt: 0.8 },
      log: quiet,
    });
    const stream = streamText({ model, prompt: "hi" });
    expect(await stream.text).toBe("ciao");
    await new Promise((r) => setTimeout(r, 0));
    expect(ledger.summary().byTask.chat).toBeCloseTo(0.001 + 0.0005);
  });

  it("keeps the ledger's options from the provider and the Gateway on a streamed turn that falls back", async () => {
    const entries: SpendEntry[] = [];
    const ledger = Object.assign(new MemorySpendLedger(), {
      record: (entry: SpendEntry) => void entries.push(entry),
    });
    const primary = new MockLanguageModelV4({
      modelId: "claude-haiku-5-5",
      doStream: async () => {
        throw apiError(529, "Overloaded");
      },
    });
    const gateway = new MockLanguageModelV4({
      modelId: "anthropic/claude-haiku-5.5",
      doStream: {
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start", id: "t" },
            { type: "text-delta", id: "t", delta: "ciao" },
            { type: "text-end", id: "t" },
            { type: "finish", finishReason: { unified: "stop", raw: "end_turn" }, usage: usage(10_000, 1_000) },
          ],
        }),
      },
    });
    const model = meteredModel({
      task: "chat",
      primary: { model: primary, provider: "anthropic", modelId: "claude-haiku-5-5" },
      fallback: { model: gateway, provider: "gateway", modelId: "anthropic/claude-haiku-5.5" },
      ledger: () => ledger,
      budget: { warnAt: 0.8 },
      log: quiet,
    });
    // What eve sends for a tutor turn: the selection's modelOptions.providerOptions (eveModelSelection).
    const stream = streamText({
      model,
      prompt: "hi",
      maxRetries: 0,
      providerOptions: { anthropic: { effort: "low" }, pylab: { purpose: "chat_turn", userRef: "0123456789abcdef" } },
    });
    expect(await stream.text).toBe("ciao");
    await new Promise((r) => setTimeout(r, 0));
    const sent = [...primary.doStreamCalls, ...gateway.doStreamCalls].map((c) => c.providerOptions);
    expect(sent).toHaveLength(2);
    expect(JSON.stringify(sent)).not.toContain("pylab");
    expect(JSON.stringify(sent)).not.toContain("0123456789abcdef");
    expect(sent[1]).toEqual({ anthropic: { effort: "low" } });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      task: "chat",
      provider: "gateway",
      fallback: true,
      purpose: "chat_turn",
      userRef: "0123456789abcdef",
    });
  });

  it("knows which errors another route can fix", () => {
    expect(shouldFallBack(new TypeError("fetch failed"))).toBe(true);
    expect(shouldFallBack(apiError(401))).toBe(true);
    expect(shouldFallBack(apiError(503))).toBe(true);
    expect(shouldFallBack(apiError(404))).toBe(false);
    expect(shouldFallBack(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBe(false);
  });
});

describe("fallback log", () => {
  it("never carries the request or response body", async () => {
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const error = new APICallError({
      message: "Overloaded",
      url: "https://api.anthropic.com/v1/messages",
      requestBodyValues: { messages: [{ role: "user", content: "SECRET learner answer" }] },
      responseBody: '{"echo":"SECRET learner answer"}',
      statusCode: 529,
    });
    const model = meteredModel({
      task: "chat",
      primary: {
        model: new MockLanguageModelV4({
          doGenerate: async () => {
            throw error;
          },
        }),
        provider: "anthropic",
        modelId: "claude-haiku-5-5",
      },
      fallback: {
        model: new MockLanguageModelV4({ doGenerate: result("gw") }),
        provider: "gateway",
        modelId: "anthropic/claude-haiku-5.5",
      },
      ledger: () => new MemorySpendLedger(),
      budget: { warnAt: 0.8 },
      log,
    });
    await generateText({ model, prompt: "SECRET learner answer", maxRetries: 0 });
    const logged = JSON.stringify([...log.warn.mock.calls, ...log.info.mock.calls, ...log.error.mock.calls]);
    expect(logged).toContain("529");
    expect(logged).not.toContain("SECRET");
  });
});
