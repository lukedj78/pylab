"use server";

import { type ItemRunReport, runItemReference } from "@pylab/services";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { requirePermission } from "@/lib/access";

export type RunItemState = { status: "idle" } | { status: "done"; report: ItemRunReport } | { status: "error" };

/** I3: runs an item's reference solution against its tests in the server sandbox. Authors only; the run is never stored. */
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
