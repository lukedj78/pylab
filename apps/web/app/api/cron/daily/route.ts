import { getDb, retentionRepository } from "@pylab/db";
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { retentionDays } from "@/lib/retention";

// A run reads every person one at a time: give it room.
export const maxDuration = 300;

/**
 * The daily job (vercel.json, 03:00 UTC). For now one task: when DATA_RETENTION_DAYS is set, the learner's code older
 * than that is cleared from code_submissions (the outcome stays). Vercel Cron calls it with the CRON_SECRET bearer.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const days = retentionDays();
  const retention = days === null ? null : { days, ...(await retentionRepository.purge(getDb(), days)) };
  return NextResponse.json({ retention });
}
