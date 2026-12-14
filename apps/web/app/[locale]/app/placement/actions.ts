"use server";

import {
  answerPlacement,
  DailyLimitError,
  type PlacementAnswer,
  PracticeError,
  startPlacement,
  startPlacementPath,
} from "@pylab/services";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { currentCaller, requireLearner } from "@/lib/session";

/** "Start the test" / "Resume the test" (B1): the open attempt or a new one, then the question it is on. */
export async function startPlacementAction(): Promise<void> {
  const learner = await requireLearner("/app/placement");
  await startPlacement(learner, { locale: await getLocale() });
  redirect({ href: "/app/placement/run", locale: await getLocale() });
}

const target = { attemptId: z.uuid(), itemId: z.string().min(1).max(64) };
const answerSchema = z.discriminatedUnion("kind", [
  z.object({ ...target, kind: z.literal("choice"), choice: z.number().int().min(0).max(9) }),
  z.object({ ...target, kind: z.literal("skip") }),
  z.object({ ...target, kind: z.literal("code"), code: z.string().max(100_000) }),
]);

export type PlacementActionResult =
  | { ok: true; done: boolean }
  | { ok: false; error: "session" | "stale" | "limit" | "failed" };

/**
 * One answer (B2/B3). The learner comes from the session; right or wrong is never told back during the test. `stale`:
 * the page showed an item the test no longer asks (another tab answered it): the page reloads the current one.
 */
export async function answerPlacementAction(answer: PlacementAnswer): Promise<PlacementActionResult> {
  const caller = await currentCaller();
  if (!caller) return { ok: false, error: "session" };
  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success) return { ok: false, error: "failed" };
  try {
    const { done } = await answerPlacement({ userId: caller.userId }, parsed.data, { locale: await getLocale() });
    revalidatePath("/[locale]/app/placement/run", "page");
    return { ok: true, done };
  } catch (error) {
    if (error instanceof DailyLimitError) return { ok: false, error: "limit" };
    if (error instanceof PracticeError && (error.code === "conflict" || error.code === "not_found")) {
      return { ok: false, error: "stale" };
    }
    if (error instanceof PracticeError) return { ok: false, error: "failed" };
    console.error(`[placement] answer failed (${error instanceof Error ? error.name : "error"})`);
    return { ok: false, error: "failed" };
  }
}

/**
 * "Start the path" on the result (B4): the path the test points to becomes the learner's, then Today. The page sends
 * the result it showed; a newer one (a retake finished in another tab) or none reloads the page instead.
 */
export async function startPlacementPathAction(attemptId: string): Promise<void> {
  const learner = await requireLearner("/app/placement/result");
  const locale = await getLocale();
  const id = z.uuid().safeParse(attemptId);
  let started = false;
  if (id.success) {
    try {
      await startPlacementPath(learner, id.data, { locale });
      started = true;
    } catch (error) {
      if (!(error instanceof PracticeError)) throw error;
    }
  }
  revalidatePath("/[locale]/app", "layout");
  redirect({ href: started ? "/app" : "/app/placement/result", locale });
}
