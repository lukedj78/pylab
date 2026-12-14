import { describe, expect, it } from "vitest";
import { estimateCostUsd, MemorySpendLedger, monthKey } from "../src/spend.ts";

const usage = (input: number, output: number, cacheRead = 0, cacheWrite = 0) => ({
  inputTokens: input,
  outputTokens: output,
  cacheReadTokens: cacheRead,
  cacheWriteTokens: cacheWrite,
});

describe("spend", () => {
  it("prices a call at list prices, cache reads and writes apart", () => {
    // Sonnet 5.5: $2 in, $10 out, $0.10 cache read, $2.50 cache write per million.
    expect(estimateCostUsd("claude-sonnet-5-5", usage(1_000_000, 100_000))).toBeCloseTo(3);
    expect(estimateCostUsd("claude-sonnet-5-5", usage(1_000_000, 0, 800_000, 100_000))).toBeCloseTo(0.2 + 0.08 + 0.25);
    expect(estimateCostUsd("unknown-model", usage(1, 1))).toBeUndefined();
  });

  it("bills Haiku 5.5 above 100K input tokens at its long-context prices", () => {
    expect(estimateCostUsd("claude-haiku-5-5", usage(100_000, 10_000))).toBeCloseTo(0.01 + 0.005);
    expect(estimateCostUsd("claude-haiku-5-5", usage(200_000, 10_000))).toBeCloseTo(0.1 + 0.025);
  });

  it("sums a month by provider, task and model", () => {
    const ledger = new MemorySpendLedger();
    const dec = new Date("2026-12-10T12:00:00Z");
    const base = { usage: usage(0, 0), fallback: false };
    ledger.record({ ...base, at: dec, task: "chat", provider: "anthropic", modelId: "claude-haiku-5-5", usd: 1 });
    ledger.record({ ...base, at: dec, task: "assess", provider: "anthropic", modelId: "claude-sonnet-5-5", usd: 2 });
    ledger.record({
      ...base,
      at: dec,
      task: "chat",
      provider: "gateway",
      modelId: "anthropic/claude-haiku-5.5",
      usd: 0.5,
      fallback: true,
    });
    ledger.record({
      ...base,
      at: new Date("2026-11-30T23:59:00Z"),
      task: "chat",
      provider: "anthropic",
      modelId: "claude-haiku-5-5",
      usd: 99,
    });
    expect(monthKey(dec)).toBe("2026-12");
    expect(ledger.monthToDate("anthropic", dec)).toBe(3);
    const s = ledger.summary(dec);
    expect(s.totalUsd).toBeCloseTo(3.5);
    expect(s.byTask).toEqual({ chat: 1.5, assess: 2 });
    expect(s.byProvider).toEqual({ anthropic: 3, gateway: 0.5 });
    expect(s.calls).toBe(3);
    expect(s.fallbackCalls).toBe(1);
  });
});
