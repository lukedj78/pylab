import { describe } from "vitest";
import { localProcessClient } from "../src/server/local-client.ts";
import { createServerRunner } from "../src/server/runner.ts";
import { aiSuite } from "./support/ai-suite.ts";
import { concurrencySuite } from "./support/concurrency-suite.ts";
import { securitySuite } from "./support/security-suite.ts";

const limits = { timeoutMs: 2_000, memoryMb: 128, maxOutputBytes: 64 * 1024 };
const runner = createServerRunner({ client: localProcessClient(), limits });

describe("server runner with a local python3", () => {
  securitySuite("local", () => runner, {
    server: true,
    timeoutMs: limits.timeoutMs,
    // RLIMIT_AS is enforced on Linux (CI on ubuntu, the Vercel microVM) but ignored by macOS (CI on the Mac runner).
    memoryCap: process.platform === "linux",
  });
  concurrencySuite("local", () => runner, { timeoutMs: limits.timeoutMs });
  aiSuite("local", () => runner);
});
