import type { SandboxClient, SandboxHandle, SandboxNetwork } from "./client.ts";

/**
 * Our network rule in Vercel Sandbox's terms: deny-all, or a list holding the one host the AI final project may reach
 * (#20). With a list, every address not on it is denied (@vercel/sandbox `NetworkPolicy`).
 */
export function vercelNetworkPolicy(network: SandboxNetwork): "deny-all" | { allow: string[] } {
  return network === "deny-all" ? "deny-all" : { allow: [network.allowHost] };
}

export interface VercelCredentials {
  teamId: string;
  projectId: string;
  token: string;
}

/**
 * Vercel Sandbox (Firecracker microVM). Authenticates with the Vercel OIDC
 * token when the app runs on Vercel, or with explicit credentials elsewhere.
 * Each run gets a fresh, non-persistent sandbox that is stopped afterwards, so
 * nothing from one learner's run is visible to the next.
 */
export function vercelSandboxClient(credentials?: VercelCredentials): SandboxClient {
  return {
    kind: "vercel",
    async create(params, signal) {
      const { Sandbox } = await import("@vercel/sandbox");
      const sandbox = await Sandbox.create({
        ...(credentials ?? {}),
        region: params.region,
        networkPolicy: vercelNetworkPolicy(params.networkPolicy),
        resources: { vcpus: params.vcpus },
        timeout: params.timeoutMs,
        persistent: false,
        tags: params.tags,
        signal,
      });
      const handle: SandboxHandle = {
        // The session's own working directory: the image decides it (not always /vercel/sandbox), and writeFiles puts
        // relative paths there, so files and cwd always agree.
        workdir: sandbox.cwd || "/vercel/sandbox",
        async writeFiles(files) {
          await sandbox.writeFiles(files.map((f) => ({ path: f.path, content: f.content })));
        },
        async runCommand(p) {
          const done = await sandbox.runCommand({
            cmd: p.cmd,
            args: p.args,
            cwd: p.cwd,
            env: p.env ?? {},
            timeoutMs: p.timeoutMs,
            signal: p.signal,
          });
          return {
            exitCode: done.exitCode,
            stdout: () => done.stdout(),
            stderr: () => done.stderr(),
          };
        },
        async stop() {
          await sandbox.stop();
        },
      };
      return handle;
    },
  };
}
