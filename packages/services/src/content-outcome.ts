import { contentCheckRepository, type Db } from "@pylab/db";
import type { ContentCheckReport } from "./content-check.ts";

/**
 * Keeps the outcome of a run of the content checks (#7), so the Overview can show it without a nightly job. Only ids,
 * check names and short details are stored, as in the report. A failure to write never fails the check or the publish
 * that called it: the outcome is a record, not a gate.
 */
export async function keepOutcome(
  db: Db,
  release: number,
  scope: "full" | "partial",
  report: ContentCheckReport,
  who?: { userId: string },
): Promise<void> {
  try {
    await contentCheckRepository.record(db, {
      release,
      source: who ? "manual" : "publish",
      scope,
      ok: report.ok,
      runs: report.runs,
      scanned: report.scanned,
      problems: report.problems.map((p) => ({ id: p.id, check: p.check, detail: p.detail })),
      ranBy: who?.userId ?? null,
    });
  } catch (error) {
    console.error("[content-checks] the outcome was not kept", error instanceof Error ? error.message : error);
  }
}
