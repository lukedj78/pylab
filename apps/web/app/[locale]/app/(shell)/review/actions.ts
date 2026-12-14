"use server";

import { answerReviewCard, PracticeError } from "@pylab/services";
import { currentCaller } from "@/lib/session";

/**
 * The review's server action. It reads the learner from the verified session (never from its arguments) and goes
 * through @pylab/services, which grades the answer with the key it keeps. Failures come back as a code: `session`
 * (signed out), `refused` (a conflict: the card is not due any more, or was answered in another tab) or `failed`.
 */
export async function answerReviewAction(lessonId: string, itemId: string, choice: number, responseMs: number) {
  const caller = await currentCaller();
  if (!caller) return { ok: false as const, error: "session" as const };
  try {
    const value = await answerReviewCard({ userId: caller.userId }, { lessonId, itemId, choice, responseMs });
    // No revalidation: it would re-render this page under the learner (the card just answered is no longer due) and
    // end the run. Today is rendered on each visit, so its "review first" count is fresh anyway.
    return { ok: true as const, value };
  } catch (error) {
    // Only a conflict means the card was answered elsewhere; any other refusal is a failure to check.
    if (error instanceof PracticeError && error.code === "conflict")
      return { ok: false as const, error: "refused" as const };
    console.error(`[review] action failed (${error instanceof Error ? error.name : "error"})`);
    return { ok: false as const, error: "failed" as const };
  }
}
