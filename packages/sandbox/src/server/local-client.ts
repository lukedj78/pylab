import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SandboxClient } from "./client.ts";

/**
 * Runs the harness with a local python3 in a temporary directory. For
 * development and tests only: there is no VM and no network isolation beyond
 * what the harness itself enforces, so it refuses to start in production.
 */
export function localProcessClient(options: { python?: string; allowInProduction?: boolean } = {}): SandboxClient {
  const python = options.python ?? "python3";
  if (process.env.NODE_ENV === "production" && !options.allowInProduction) {
    throw new Error("localProcessClient is not isolated and must not run in production");
  }
  return {
    kind: "local",
    async create() {
      const workdir = await mkdtemp(join(tmpdir(), "pylab-sandbox-"));
      return {
        workdir,
        async writeFiles(files) {
          for (const f of files) await writeFile(join(workdir, f.path), f.content, "utf8");
        },
        runCommand(p) {
          return new Promise((resolve, reject) => {
            const cmd = p.cmd === "python3" ? python : p.cmd;
            const child = spawn(cmd, p.args, {
              cwd: p.cwd,
              // Only PATH and the command's own variables reach the child. (Next's types make NODE_ENV required on
              // ProcessEnv, hence the cast.)
              env: {
                ...p.env,
                PATH: process.env.PATH ?? "/usr/bin:/bin",
              } as Partial<NodeJS.ProcessEnv> as NodeJS.ProcessEnv,
              stdio: ["ignore", "pipe", "pipe"],
              signal: p.signal,
            });
            let stdout = "";
            let stderr = "";
            child.stdout.setEncoding("utf8").on("data", (d: string) => {
              stdout += d;
            });
            child.stderr.setEncoding("utf8").on("data", (d: string) => {
              stderr += d;
            });
            const timer = setTimeout(() => child.kill("SIGKILL"), p.timeoutMs);
            child.on("error", (err) => {
              clearTimeout(timer);
              reject(err);
            });
            child.on("close", (code, signal) => {
              clearTimeout(timer);
              resolve({
                exitCode: code ?? (signal === "SIGKILL" ? 137 : 1),
                stdout: async () => stdout,
                stderr: async () => stderr,
              });
            });
          });
        },
        async stop() {
          await rm(workdir, { recursive: true, force: true });
        },
      };
    },
  };
}
