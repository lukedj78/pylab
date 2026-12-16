"use server";

import { getDb } from "@pylab/db";
import { type ContentCheckReport, checkPublishedContent, type ItemRunReport, runItemReference } from "@pylab/services";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { requirePermission } from "@/lib/access";

export type RunItemState = { status: "idle" } | { status: "done"; report: ItemRunReport } | { status: "error" };

/** I3: runs an item's reference solution against its tests on the trusted runner. Authors only; the run is never stored. */
export async function runItemAction(_previous: RunItemState, formData: FormData): Promise<RunItemState> {
  const requested = String(formData.get("locale"));
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const actor = await requirePermission(locale, { itemBank: ["author"] }, "/app/admin/items");
  try {
    const report = await runItemReference(actor, String(formData.get("item") ?? ""));
    return report ? { status: "done", report } : { status: "error" };
  } catch {
    return { status: "error" };
  }
}

export type CheckAllState =
  | { status: "idle" }
  | { status: "done"; report: ContentCheckReport & { release: number } }
  | { status: "error" };

/**
 * "Check everything" (#7): the content checks on the published release, on the trusted runner (no sandbox). Authors
 * only. The outcome is kept (the Overview reads it); the report names ids and checks, never code.
 */
export async function checkAllAction(_previous: CheckAllState, formData: FormData): Promise<CheckAllState> {
  const requested = String(formData.get("locale"));
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const actor = await requirePermission(locale, { itemBank: ["author"] }, "/app/admin/items");
  try {
    return {
      status: "done",
      report: await checkPublishedContent(actor, undefined, undefined, { db: getDb(), userId: actor.userId }),
    };
  } catch (error) {
    console.error("[admin/items] content check failed", error instanceof Error ? error.message : error);
    return { status: "error" };
  }
}
