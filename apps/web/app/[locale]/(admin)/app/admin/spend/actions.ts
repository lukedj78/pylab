"use server";

import { NotAllowedError, setAiCostThreshold, setAiProjectCap } from "@pylab/services";
import { revalidatePath } from "next/cache";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { requirePermission } from "@/lib/access";

export type ThresholdState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; reason: "invalid" | "generic" };

/** I4: sets the AI cost target per active user. The permission is checked here (403 for anyone without it) and again in the service. */
export async function setThresholdAction(_previous: ThresholdState, formData: FormData): Promise<ThresholdState> {
  const requested = String(formData.get("locale"));
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const actor = await requirePermission(locale, { aiSpend: ["read", "configure"] }, "/app/admin/spend");
  try {
    await setAiCostThreshold(actor, formData.get("threshold"));
  } catch (error) {
    if (error instanceof NotAllowedError) throw error;
    if (error instanceof RangeError) return { status: "error", reason: "invalid" };
    console.error("[ai-spend] the cost threshold was not saved", error instanceof Error ? error.message : error);
    return { status: "error", reason: "generic" };
  }
  revalidatePath(`/${locale}/app/admin/spend`);
  return { status: "saved" };
}

/** I4: sets the AI project's cap per student per attempt, in euros. Checked here (403) and again in the service. */
export async function setProjectCapAction(_previous: ThresholdState, formData: FormData): Promise<ThresholdState> {
  const requested = String(formData.get("locale"));
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const actor = await requirePermission(locale, { aiSpend: ["read", "configure"] }, "/app/admin/spend");
  try {
    await setAiProjectCap(actor, formData.get("cap"));
  } catch (error) {
    if (error instanceof NotAllowedError) throw error;
    if (error instanceof RangeError) return { status: "error", reason: "invalid" };
    console.error("[ai-spend] the AI project cap was not saved", error instanceof Error ? error.message : error);
    return { status: "error", reason: "generic" };
  }
  revalidatePath(`/${locale}/app/admin/spend`);
  return { status: "saved" };
}
