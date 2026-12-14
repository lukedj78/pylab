"use server";

import { learningPathSchema } from "@pylab/contracts";
import { changePath, PracticeError } from "@pylab/services";
import { revalidatePath } from "next/cache";
import { currentCaller } from "@/lib/session";

export type ChangePathResult = { ok: true } | { ok: false; error: "session" | "failed" };

/**
 * "Confirm" on D2: the learner chose the path on the dialog, so it becomes theirs. Lessons done stay done; Today and
 * the Path page read the new path at once.
 */
export async function changePathAction(path: string): Promise<ChangePathResult> {
  const caller = await currentCaller();
  if (!caller) return { ok: false, error: "session" };
  const parsed = learningPathSchema.safeParse(path);
  if (!parsed.success) return { ok: false, error: "failed" };
  try {
    await changePath({ userId: caller.userId }, parsed.data);
  } catch (error) {
    if (error instanceof PracticeError) return { ok: false, error: "failed" };
    throw error;
  }
  revalidatePath("/[locale]/app", "layout");
  return { ok: true };
}
