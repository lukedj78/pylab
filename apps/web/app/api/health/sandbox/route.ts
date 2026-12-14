import { checkServerSandbox } from "@pylab/services";
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";

// Never cached; booting a microVM takes a few seconds and the probes run together.
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Whether the server sandbox works in this deployment: hidden tests, the time and memory limits and the harness refusing sockets,
 * on the same runner practice and exams use. It boots real sandboxes (cost), so it needs `Authorization: Bearer
 * $CRON_SECRET`, like the cron; `scripts/smoke.mjs` calls it. 200 when every check passes, 503 otherwise. The body
 * names checks, never code or tests.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const headers = { "Cache-Control": "no-store" };
  try {
    const report = await checkServerSandbox();
    return NextResponse.json(report, { status: report.ok ? 200 : 503, headers });
  } catch (error) {
    console.error("[health/sandbox] check failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "check failed" }, { status: 503, headers });
  }
}
