import { getDb, pingDatabase } from "@pylab/db";
import { NextResponse } from "next/server";

// Never cached: a monitor or the post-deploy smoke test must see the database as it is now.
export const dynamic = "force-dynamic";

/**
 * Liveness for uptime monitors and `scripts/smoke.mjs`: 200 with `{ ok: true, db: "ok" }` when the database answers
 * a `select 1` as the application role, 503 otherwise. It names no host, no version and no error text: the reason
 * goes to the server log only.
 */
export async function GET() {
  const started = Date.now();
  try {
    await pingDatabase(getDb());
    return NextResponse.json(
      { ok: true, db: "ok", ms: Date.now() - started },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[health] database check failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
