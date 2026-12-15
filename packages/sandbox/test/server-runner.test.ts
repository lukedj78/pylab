import { describe, expect, it, vi } from "vitest";
import { HARNESS_SOURCE } from "../src/harness/source.ts";
import type { SandboxClient, SandboxCommandParams, SandboxCreateParams } from "../src/server/client.ts";
import { createServerRunner, sandboxCreateParams } from "../src/server/runner.ts";

function fakeClient(
  command: (p: SandboxCommandParams, files: Map<string, string>) => { exitCode: number; stdout: string },
) {
  const created: SandboxCreateParams[] = [];
  const stop = vi.fn(async () => {});
  const files = new Map<string, string>();
  const client: SandboxClient = {
    kind: "vercel",
    async create(params) {
      created.push(params);
      return {
        workdir: "/vercel/sandbox",
        async writeFiles(list) {
          for (const f of list) files.set(f.path, f.content);
        },
        async runCommand(p) {
          const out = command(p, files);
          return { exitCode: out.exitCode, stdout: async () => out.stdout, stderr: async () => "" };
        },
        stop,
      };
    },
  };
  return { client, created, stop, files };
}

function okLine(nonce: string) {
  return `${nonce}${JSON.stringify({ v: 1, status: "ok", stdout: "", stderr: "", testOutput: "", outputTruncated: false, error: null, testsRan: true, tests: [{ name: "test_a", passed: true, message: null, errorType: null }], missing: [] })}`;
}

describe("server runner", () => {
  it("creates a deny-all sandbox in Frankfurt", () => {
    const params = sandboxCreateParams({ timeoutMs: 5_000, memoryMb: 128, maxOutputBytes: 1024 });
    expect(params.region).toBe("fra1");
    expect(params.networkPolicy).toBe("deny-all");
    expect(params.vcpus).toBe(1);
  });

  it("sends the harness and the request, runs python3 isolated and stops the sandbox", async () => {
    const fake = fakeClient((p, files) => {
      expect(p.cmd).toBe("python3");
      expect(p.args.slice(0, 1)).toEqual(["-I"]);
      expect(p.timeoutMs).toBe(5_000 + 2_000);
      const config = JSON.parse(files.get("request.json") as string);
      expect(config).toMatchObject({
        tests: "def test_a(): pass",
        timeoutMs: 5_000,
        memoryMb: 128,
        enforceLimits: true,
      });
      return { exitCode: 0, stdout: `${okLine(config.nonce)}\n` };
    });
    const runner = createServerRunner({ client: fake.client });
    const result = await runner.run({ code: "", tests: "def test_a(): pass" });
    expect(result.allPassed).toBe(true);
    expect(result.runner).toBe("vercel");
    expect(fake.files.get("harness.py")).toBe(HARNESS_SOURCE);
    expect(fake.created[0]?.networkPolicy).toBe("deny-all");
    expect(fake.stop).toHaveBeenCalledTimes(1);
  });

  it("sends output-case stdins but never the expected outputs", async () => {
    let sent = "";
    const fake = fakeClient((_p, files) => {
      sent = files.get("request.json") as string;
      return { exitCode: 0, stdout: "" };
    });
    await createServerRunner({ client: fake.client }).run({
      code: "print(input())",
      cases: [{ name: "a", stdin: "in-1", stdout: "SECRET-EXPECTED" }],
    });
    expect(JSON.parse(sent).cases).toEqual(["in-1"]);
    expect(sent).not.toContain("SECRET-EXPECTED");
  });

  it("stops the sandbox even when the command fails", async () => {
    const fake = fakeClient(() => {
      throw new Error("boom");
    });
    await expect(createServerRunner({ client: fake.client }).run({ code: "" })).rejects.toThrow("boom");
    expect(fake.stop).toHaveBeenCalledTimes(1);
  });

  it("treats output without the right nonce as crashed", async () => {
    const fake = fakeClient(() => ({ exitCode: 0, stdout: okLine("@@pylab:forged@@") }));
    const result = await createServerRunner({ client: fake.client }).run({ code: "" });
    expect(result.status).toBe("crashed");
    expect(result.allPassed).toBe(false);
  });

  it("maps the CPU-time limit signal to timeout", async () => {
    const fake = fakeClient(() => ({ exitCode: 152, stdout: "" }));
    expect((await createServerRunner({ client: fake.client }).run({ code: "" })).status).toBe("timeout");
  });
});
