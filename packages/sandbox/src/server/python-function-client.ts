import { createHmac } from "node:crypto";
import { z } from "zod";
import type { SandboxClient, SandboxCommandResult } from "./client.ts";

/**
 * A client for the deployment's own Python function (`apps/web/api/trusted_python.py`, #7): the Node.js functions on
 * Vercel have no Python, so the trusted runner sends its runs there. For code PyLab writes itself only: it is the
 * trusted runner's client, never the sandbox's.
 *
 * Each command is one signed POST with the files written so far: the function writes them to a fresh folder, runs
 * `python` with an empty environment and answers with the exit code and the output. `{workdir}` in the arguments
 * stands for that folder.
 */
export interface PythonFunctionOptions {
  /** The function's URL: `https://<production domain>/api/trusted_python`. */
  url: string;
  /**
   * The deployment's BETTER_AUTH_SECRET, which never leaves the server: requests are signed with a key derived from it
   * and from `deployment`, never with the secret itself.
   */
  secret: string;
  /** The deployment the function belongs to (VERCEL_DEPLOYMENT_ID): another deployment's function refuses the call. */
  deployment: string;
  /** Vercel's "Protection Bypass for Automation" secret, for a preview calling its own protected URL. */
  protectionBypass?: string;
  /** For tests. */
  fetch?: typeof fetch;
  /** For tests: the clock the signature is stamped with, in seconds. */
  now?: () => number;
}

export const PYTHON_FUNCTION_WORKDIR = "{workdir}";

const SIGNING_CONTEXT = "pylab trusted python v1";

/** The key requests are signed with, as the function derives it (`signing_key` in trusted_python.py). */
export function pythonFunctionSigningKey(secret: string, deployment: string): Buffer {
  return createHmac("sha256", secret).update(`${SIGNING_CONTEXT}\n${deployment}`).digest();
}

/** `X-PyLab-Signature: t=<seconds>,v1=<hex HMAC-SHA256 of "<t>." + body>`. */
export function signPythonFunctionRequest(secret: string, deployment: string, body: string, seconds: number): string {
  const stamp = String(Math.floor(seconds));
  const mac = createHmac("sha256", pythonFunctionSigningKey(secret, deployment))
    .update(`${stamp}.${body}`)
    .digest("hex");
  return `t=${stamp},v1=${mac}`;
}

const answerSchema = z.object({ exitCode: z.number().int(), stdout: z.string(), stderr: z.string() });

/** Time for the request itself on top of the run: a cold start of the function, the upload. */
const REQUEST_GRACE_MS = 15_000;

export function pythonFunctionClient(options: PythonFunctionOptions): SandboxClient {
  if (!options.secret) throw new Error("pythonFunctionClient needs the deployment's BETTER_AUTH_SECRET");
  const send = options.fetch ?? fetch;
  const now = options.now ?? (() => Date.now() / 1000);
  return {
    // Results say "local": a Python process without a microVM, like the development client. Never stored.
    kind: "local",
    async create() {
      const files: { path: string; content: string }[] = [];
      return {
        workdir: PYTHON_FUNCTION_WORKDIR,
        async writeFiles(added) {
          files.push(...added);
        },
        async runCommand(params): Promise<SandboxCommandResult> {
          if (params.cmd !== "python3") throw new Error("the Python function runs python3 only");
          const body = JSON.stringify({
            files,
            args: params.args,
            env: params.env ?? {},
            timeoutMs: params.timeoutMs,
          });
          const signal = AbortSignal.any([
            AbortSignal.timeout(params.timeoutMs + REQUEST_GRACE_MS),
            ...(params.signal ? [params.signal] : []),
          ]);
          const response = await send(options.url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-PyLab-Signature": signPythonFunctionRequest(options.secret, options.deployment, body, now()),
              ...(options.protectionBypass ? { "x-vercel-protection-bypass": options.protectionBypass } : {}),
            },
            body,
            signal,
            cache: "no-store",
            // A redirect would carry the content and the signature somewhere else.
            redirect: "error",
          });
          if (!response.ok) throw new Error(`the Python function answered ${response.status}`);
          const answer = answerSchema.parse(await response.json());
          return {
            exitCode: answer.exitCode,
            stdout: async () => answer.stdout,
            stderr: async () => answer.stderr,
          };
        },
        async stop() {},
      };
    },
  };
}
