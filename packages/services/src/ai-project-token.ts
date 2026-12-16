import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * The token of the AI exam's final project (#20): which attempt, which run, which phase, until when. The server signs
 * it before a sandbox run of the project and hands it to `pylab_ai` in that run; PyLab's model endpoint accepts a call
 * only with a valid one (`completeAiProjectCall`). It also dies when the project is handed in or the attempt ends,
 * which the endpoint checks on every call.
 */

/** A run on the example (the learner's Run) or the hand-in (every test, hidden ones included). */
export type AiProjectPhase = "run" | "hand_in";

/** The share of the cap the learner's Runs may spend: the rest is kept for the hand-in's tests. */
export const AI_PROJECT_RUN_SHARE = 0.6;

/** How long a run's token holds: the longest a sandbox run of the project can last, and a margin. */
export const AI_PROJECT_TOKEN_TTL_MS = 5 * 60_000;

type Claims = { a: string; u: string; r: string; p: AiProjectPhase; e: number };

const b64 = (value: Buffer | string) => Buffer.from(value).toString("base64url");

function signingKey(env: Record<string, string | undefined> = process.env): Buffer {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("BETTER_AUTH_SECRET is needed to sign the AI project's tokens");
  // A key of its own, derived from the app's secret: a token here can never pass as anything else.
  return createHmac("sha256", secret).update("pylab:ai-project-token:v1").digest();
}

/** A token for one run of an attempt's project; it dies at `expiresAt`, at the hand-in and when the attempt ends. */
export function issueAiProjectToken(
  claims: { attemptId: string; userId: string; runId: string; phase: AiProjectPhase; expiresAt: Date },
  env?: Record<string, string | undefined>,
): string {
  const payload = b64(
    JSON.stringify({
      a: claims.attemptId,
      u: claims.userId,
      r: claims.runId,
      p: claims.phase,
      e: claims.expiresAt.getTime(),
    } satisfies Claims),
  );
  const mac = b64(createHmac("sha256", signingKey(env)).update(payload).digest());
  return `${payload}.${mac}`;
}

/** The token's claims when its signature holds and it has not expired; null otherwise. */
export function readAiProjectToken(
  token: string,
  now: Date = new Date(),
  env?: Record<string, string | undefined>,
): { attemptId: string; userId: string; runId: string; phase: AiProjectPhase; expiresAt: Date } | null {
  const [payload, mac, extra] = token.split(".");
  if (!payload || !mac || extra !== undefined || token.length > 1_000) return null;
  const expected = createHmac("sha256", signingKey(env)).update(payload).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let claims: Claims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Claims;
  } catch {
    return null;
  }
  if (typeof claims.e !== "number" || claims.e <= now.getTime()) return null;
  if (claims.p !== "run" && claims.p !== "hand_in") return null;
  return { attemptId: claims.a, userId: claims.u, runId: claims.r, phase: claims.p, expiresAt: new Date(claims.e) };
}

/** A new run of the project: its id and its token. */
export function newAiProjectRun(
  input: { attemptId: string; userId: string; phase: AiProjectPhase },
  now: Date = new Date(),
  env?: Record<string, string | undefined>,
) {
  const runId = randomUUID();
  const token = issueAiProjectToken(
    { ...input, runId, expiresAt: new Date(now.getTime() + AI_PROJECT_TOKEN_TTL_MS) },
    env,
  );
  return { runId, token };
}

/**
 * The endpoint the sandbox calls: the app's own public URL (`AI_PROJECT_ENDPOINT` overrides it). On Vercel the
 * production domain, the one Deployment Protection leaves open.
 */
export function aiProjectEndpoint(env: Record<string, string | undefined> = process.env): string | null {
  if (env.AI_PROJECT_ENDPOINT) return env.AI_PROJECT_ENDPOINT;
  const base =
    env.BETTER_AUTH_URL ?? (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : null);
  return base ? new URL("/api/ai-project/complete", base).toString() : null;
}

/**
 * The model service did not answer during the hand-in of the AI project (#20): nothing is recorded, nothing is charged,
 * and the learner hands in again. Never an outcome made up from a failed call.
 */
export class AiServiceUnavailableError extends Error {
  override name = "AiServiceUnavailableError";
  constructor() {
    super("the model service did not answer during the hand-in");
  }
}

/** The sandbox's way to the model for one run: the endpoint and the run's token, or the service is unavailable. */
export function aiGatewayFor(token: string, env: Record<string, string | undefined> = process.env) {
  const url = aiProjectEndpoint(env);
  if (!url) {
    console.error("[ai-project] no endpoint: set BETTER_AUTH_URL (or AI_PROJECT_ENDPOINT)");
    throw new AiServiceUnavailableError();
  }
  return { url, token };
}
