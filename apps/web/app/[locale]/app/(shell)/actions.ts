"use server";

import { startPath } from "@pylab/services";
import { revalidatePath } from "next/cache";
import { requireLearner } from "@/lib/session";

/** "Start from P1" on the first-access state. */
export async function startFromP1Action(): Promise<void> {
  const learner = await requireLearner("/app");
  await startPath(learner, "P1_P2");
  revalidatePath("/[locale]/app", "page");
}
