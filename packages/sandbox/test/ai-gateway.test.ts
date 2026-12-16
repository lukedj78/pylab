import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localProcessClient } from "../src/server/local-client.ts";
import { createServerRunner } from "../src/server/runner.ts";

/**
 * The AI final project's path out of the sandbox (#20): `pylab_ai` calls PyLab's endpoint with the run's token, and
 * the harness lets the program reach that endpoint and nothing else. A stand-in endpoint answers here: a model reply,
 * the cap reached, or the provider down. The local client has no firewall: what is tested is the harness's own rule
 * (the Vercel firewall's list is tested in pylab-ai.test.ts).
 */

type Seen = { authorization: string | undefined; body: unknown };
const seen: Seen[] = [];
let mode: "ok" | "cap" | "down" = "ok";
let server: Server;
let url = "";

const read = (req: IncomingMessage) =>
  new Promise<string>((resolve) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => resolve(body));
  });

beforeAll(async () => {
  server = createServer(async (req, res) => {
    seen.push({ authorization: req.headers.authorization, body: JSON.parse(await read(req)) });
    res.setHeader("content-type", "application/json");
    if (mode === "cap") {
      res.statusCode = 402;
      res.end(JSON.stringify({ error: "cap_reached" }));
      return;
    }
    if (mode === "down") {
      res.statusCode = 503;
      res.end(JSON.stringify({ error: "unavailable" }));
      return;
    }
    res.end(
      JSON.stringify({
        model: "claude-test",
        text: '{"label": "positive"}',
        data: { label: "positive" },
        toolCalls: [],
        stopReason: "end_turn",
        usage: { inputTokens: 12, outputTokens: 5, costUsd: 0.00001 },
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/ai-project/complete`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const runner = createServerRunner({ client: localProcessClient(), aiWaitMs: 10_000 });
const SCHEMA = '{"type": "object", "properties": {"label": {"enum": ["positive", "negative"]}}, "required": ["label"]}';

describe("pylab_ai with the real model (#20)", () => {
  it("sends the request with the run's token and answers in the simulated model's shape", async () => {
    mode = "ok";
    seen.length = 0;
    const result = await runner.run(
      {
        code: [
          "import pylab_ai",
          `r = pylab_ai.complete("Classify: I love it", schema=${SCHEMA})`,
          "print(r.data['label'], r.model, r.usage.input_tokens, r.stop_reason)",
        ].join("\n"),
      },
      { aiGateway: { url, token: "run-token-1" } },
    );
    expect(result.error).toBeNull();
    expect(result.stdout).toBe("positive claude-test 12 end_turn\n");
    expect(seen).toHaveLength(1);
    expect(seen[0]?.authorization).toBe("Bearer run-token-1");
    expect(seen[0]?.body).toMatchObject({ messages: [{ role: "user", content: "Classify: I love it" }] });
  });

  it("raises BudgetExceededError past the cap, and ServiceUnavailableError when the provider is down", async () => {
    const code = [
      "import pylab_ai",
      "try:",
      "    pylab_ai.complete('hi')",
      "except pylab_ai.PylabAIError as e:",
      "    print(type(e).__name__)",
    ].join("\n");
    mode = "cap";
    expect((await runner.run({ code }, { aiGateway: { url, token: "t" } })).stdout).toBe("BudgetExceededError\n");
    mode = "down";
    expect((await runner.run({ code }, { aiGateway: { url, token: "t" } })).stdout).toBe("ServiceUnavailableError\n");
  });

  it("reaches no other host or port, even with the endpoint open", async () => {
    mode = "ok";
    const port = Number(new URL(url).port);
    const code = [
      "import socket, urllib.request",
      "def attempt(fn):",
      "    try:",
      "        fn()",
      "        print('reached')",
      "    except OSError as e:",
      "        # urllib wraps the hook's refusal in a URLError.",
      "        print('refused' if isinstance(getattr(e, 'reason', e), PermissionError) else 'unreachable')",
      "attempt(lambda: urllib.request.urlopen('http://example.com/', timeout=2))",
      "attempt(lambda: socket.getaddrinfo('pylab.evil.dev', 443))",
      `attempt(lambda: socket.create_connection(('127.0.0.1', ${port + 1}), timeout=2))`,
      `attempt(lambda: urllib.request.urlopen('http://localhost:${port + 1}/', timeout=2))`,
    ].join("\n");
    const result = await runner.run({ code }, { aiGateway: { url, token: "t" } });
    expect(result.error).toBeNull();
    expect(result.stdout).toBe("refused\nrefused\nrefused\nrefused\n");
  });

  it("without an endpoint the network stays closed and the model is the simulated one", async () => {
    const result = await runner.run({
      code: `import socket\ntry:\n    socket.getaddrinfo('127.0.0.1', ${new URL(url).port})\nexcept PermissionError:\n    print('refused')`,
    });
    expect(result.stdout).toBe("refused\n");
  });

  it("the provider's key never enters the sandbox: only the harness's own variables do", async () => {
    const before = process.env.ANTHROPIC_API_KEY;
    process.env.ANTHROPIC_API_KEY = "sk-ant-must-not-leak";
    try {
      const result = await runner.run(
        {
          code: [
            "import os",
            // Python sets LC_CTYPE itself (locale coercion); the runner passes MALLOC_ARENA_MAX and PATH.
            "print(sorted(set(os.environ) - {'LC_CTYPE', 'MALLOC_ARENA_MAX', 'PATH'}))",
            "print(any('sk-ant' in v for v in os.environ.values()))",
          ].join("\n"),
        },
        { aiGateway: { url, token: "t" } },
      );
      expect(result.stdout).toBe("[]\nFalse\n");
    } finally {
      if (before === undefined) delete process.env.ANTHROPIC_API_KEY;
      else process.env.ANTHROPIC_API_KEY = before;
    }
  });
});
