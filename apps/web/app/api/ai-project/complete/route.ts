import { AiProjectError, completeAiProjectCall } from "@pylab/services";
import { NextResponse } from "next/server";

// One call of the learner's program to the model: the model's own time (at most 45 s) and a margin.
export const maxDuration = 60;

/** The most a request may weigh before it is read: `pylab_ai` sends far less. */
const MAX_BODY_BYTES = 128_000;

/**
 * POST /api/ai-project/complete — the real model of the AI exam's final project (#20, PRD Decisions 2 and 8). Called
 * only by `pylab_ai` from the server sandbox, whose network reaches this host and nothing else, with the run's token
 * (`Authorization: Bearer …`, signed by PyLab for one run of one attempt). No session: the token is the credential.
 * Answers the model's reply in `aiResponseSchema`'s shape; 401 for a token that no longer holds (forged, expired, the
 * project handed in), 402 past the attempt's cap, 503 when the provider did not answer (nothing charged), 400 for a
 * request `pylab_ai` would not send. Never a made-up answer.
 */
export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length).trim() : "";
  if (!token) return refuse(401, "unauthorized");
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return refuse(400, "bad_request");
  let body: unknown;
  try {
    const text = await readLimited(request, MAX_BODY_BYTES);
    if (text === null) return refuse(400, "bad_request");
    body = JSON.parse(text);
  } catch {
    return refuse(400, "bad_request");
  }
  try {
    return NextResponse.json(await completeAiProjectCall(token, body), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof AiProjectError) return refuse(error.status, error.code);
    console.error(`[ai-project] the call failed (${error instanceof Error ? error.name : "error"})`);
    return refuse(503, "unavailable");
  }
}

function refuse(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

/** The body as text, read no further than `limit` bytes (a chunked body has no length to check first); null past it. */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
