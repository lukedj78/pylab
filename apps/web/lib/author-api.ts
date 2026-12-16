import "server-only";
import {
  authenticateAuthorKey,
  type ContentAuthor,
  DraftNotFoundError,
  DraftNotReadyError,
  InvalidDraftError,
  NotAllowedError,
} from "@pylab/services";
import { NextResponse } from "next/server";

/** A request body bigger than this is refused before it is parsed: a draft is a few kilobytes. */
const MAX_BODY_BYTES = 512 * 1024;

/**
 * The author API (#8): a bearer "author" key, made in the admin (I3), may write drafts and run their checks, nothing
 * else. Every request looks the key up, so a revoked key is refused at once. Errors answer with a code, never with
 * content: a draft's problems name entries, fields and rules only.
 */
export async function withAuthorKey(
  request: Request,
  handle: (key: ContentAuthor) => Promise<Response>,
): Promise<Response> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : null;
  const key = await authenticateAuthorKey(token);
  if (!key) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  try {
    return await handle(key);
  } catch (error) {
    if (error instanceof InvalidDraftError) {
      return NextResponse.json({ error: "invalid", problems: error.problems }, { status: 422 });
    }
    if (error instanceof DraftNotFoundError) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (error instanceof DraftNotReadyError) {
      return NextResponse.json({ error: "not_ready", reason: error.reason }, { status: 409 });
    }
    if (error instanceof NotAllowedError) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    console.error("[api/author] failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

/** The JSON body of a request, or an InvalidDraftError when it is missing, too large or not JSON. */
export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new InvalidDraftError(["the request is too large"]);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new InvalidDraftError(["the body is not JSON"]);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new InvalidDraftError(["the body is not a JSON object"]);
  }
  return body as Record<string, unknown>;
}

/** `[{ id, version }]` from a body's `entries`, or an InvalidDraftError. */
export function entriesOf(body: Record<string, unknown>): { id: string; version: number }[] {
  const entries = body.entries;
  if (
    !Array.isArray(entries) ||
    !entries.every(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as { id?: unknown }).id === "string" &&
        Number.isInteger((entry as { version?: unknown }).version),
    )
  ) {
    throw new InvalidDraftError(["entries: a list of { id, version }"]);
  }
  return entries.map((entry) => ({ id: entry.id, version: entry.version }));
}
