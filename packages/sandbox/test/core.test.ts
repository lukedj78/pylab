import { describe, expect, it } from "vitest";
import {
  newNonce,
  normalizeOutput,
  normalizeRequest,
  outputsMatch,
  parseHarnessOutput,
  toPublicResult,
} from "../src/core.ts";
import type { RunResult } from "../src/types.ts";

const payload = {
  v: 1,
  status: "ok",
  stdout: "hi\n",
  stderr: "",
  testOutput: "expected 42\n",
  outputTruncated: false,
  error: null,
  testsRan: true,
  tests: [
    { name: "test_a", passed: true, message: null, errorType: null },
    { name: "test_b", passed: false, message: "expected 42, got 41", errorType: "AssertionError" },
  ],
  missing: [],
};

describe("normalizeRequest", () => {
  it("applies defaults and never exceeds the runner's maximums", () => {
    const { limits } = normalizeRequest({ code: "", limits: { timeoutMs: 30_000, memoryMb: 1024 } });
    expect(limits).toEqual({ timeoutMs: 5_000, memoryMb: 128, maxOutputBytes: 65_536 });
  });

  it("allows asking for less", () => {
    const { limits } = normalizeRequest({ code: "", limits: { timeoutMs: 1_000 } });
    expect(limits.timeoutMs).toBe(1_000);
  });

  it("rejects oversized code", () => {
    expect(() => normalizeRequest({ code: "x".repeat(100_001) })).toThrow();
  });
});

describe("parseHarnessOutput", () => {
  const nonce = newNonce();

  it("parses the nonce line and computes allPassed", () => {
    const result = parseHarnessOutput(`noise\n${nonce}${JSON.stringify(payload)}\n`, nonce, "local", 10);
    expect(result?.tests).toHaveLength(2);
    expect(result?.allPassed).toBe(false);
  });

  it("is all passed only with at least one test, all green", () => {
    const green = { ...payload, tests: [payload.tests[0]] };
    expect(parseHarnessOutput(nonce + JSON.stringify(green), nonce, "local", 1)?.allPassed).toBe(true);
    const none = { ...payload, tests: [] };
    expect(parseHarnessOutput(nonce + JSON.stringify(none), nonce, "local", 1)?.allPassed).toBe(false);
  });

  it("is never all passed with a required construct missing, and keeps only names that were required", () => {
    const green = { ...payload, tests: [payload.tests[0]], missing: ["open", "goto"] };
    const line = nonce + JSON.stringify(green);
    const result = parseHarnessOutput(line, nonce, "local", 1, { code: "", requires: ["open", "with"] });
    expect(result?.missing).toEqual(["open"]);
    expect(result?.allPassed).toBe(false);
    expect(parseHarnessOutput(line, nonce, "local", 1)?.missing).toEqual([]);
    // A line without the check's answer is not trusted.
    const { missing: _missing, ...unchecked } = green;
    expect(parseHarnessOutput(nonce + JSON.stringify(unchecked), nonce, "local", 1)).toBeNull();
  });

  it("ignores lines without the nonce", () => {
    expect(parseHarnessOutput(JSON.stringify(payload), nonce, "local", 1)).toBeNull();
    expect(parseHarnessOutput(`${newNonce()}${JSON.stringify(payload)}`, nonce, "local", 1)).toBeNull();
  });

  it("refuses two result lines", () => {
    const line = nonce + JSON.stringify(payload);
    expect(parseHarnessOutput(`${line}\n${line}`, nonce, "local", 1)).toBeNull();
  });

  it("refuses malformed JSON and unknown shapes", () => {
    expect(parseHarnessOutput(`${nonce}{oops`, nonce, "local", 1)).toBeNull();
    expect(parseHarnessOutput(`${nonce}${JSON.stringify({ ...payload, v: 2 })}`, nonce, "local", 1)).toBeNull();
  });

  it("uses fresh nonces", () => {
    expect(newNonce()).not.toBe(newNonce());
  });
});

describe("toPublicResult", () => {
  it("drops test messages and test output", () => {
    const nonce = newNonce();
    const result = parseHarnessOutput(nonce + JSON.stringify(payload), nonce, "vercel", 1) as RunResult;
    const pub = toPublicResult(result);
    expect(pub).toEqual({
      status: "ok",
      stdout: "hi\n",
      outputTruncated: false,
      error: null,
      tests: [
        { name: "test_a", passed: true },
        { name: "test_b", passed: false },
      ],
      passedCount: 1,
      total: 2,
      missing: [],
      allPassed: false,
    });
    expect(JSON.stringify(pub)).not.toContain("42");
  });
});

describe("normalizeOutput", () => {
  it("ignores trailing spaces per line and trailing empty lines", () => {
    expect(normalizeOutput("a  \r\nb\t\n\n\n")).toBe("a\nb");
    expect(outputsMatch("x = 1   \n", "x = 1")).toBe(true);
  });

  it("keeps leading spaces, inner empty lines and case", () => {
    expect(outputsMatch(" a", "a")).toBe(false);
    expect(outputsMatch("a\n\nb", "a\nb")).toBe(false);
    expect(outputsMatch("A", "a")).toBe(false);
  });
});

describe("output cases", () => {
  it("compares outside Python and never sends expected outputs", () => {
    const nonce = newNonce();
    const harness = { ...payload, testsRan: false, tests: [], cases: [{ stdout: "4 \n", stderr: "", error: null }] };
    const request = { code: "", cases: [{ name: "two", stdin: "2", stdout: "4" }] };
    const result = parseHarnessOutput(nonce + JSON.stringify(harness), nonce, "local", 1, request);
    expect(result?.tests).toEqual([{ name: "two", passed: true, message: null, errorType: null, stdout: "4 \n" }]);
    expect(result?.allPassed).toBe(true);
    expect(toPublicResult(result as RunResult).tests).toEqual([{ name: "two", passed: true }]);
  });
});
