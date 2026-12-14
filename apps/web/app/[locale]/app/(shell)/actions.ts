"use server";

import { startPath } from "@pylab/services";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { requireLearner } from "@/lib/session";

/** "Start from P1" on the first-access state (C1) and on the placement test's start (B1): then Today. */
export async function startFromP1Action(): Promise<void> {
  const learner = await requireLearner("/app");
  await startPath(learner, "P1_P2");
  revalidatePath("/[locale]/app", "page");
  redirect({ href: "/app", locale: await getLocale() });
}
