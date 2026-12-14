"use server";

import { answerExam, DailyLimitError, type ExamAnswer, PracticeError, startExam } from "@pylab/services";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { currentCaller, requireLearner } from "@/lib/session";

/** "Start the exam" / "Resume the exam" (E1): the open attempt or a new one on an unseen version, then E2. */
export async function startExamAction(): Promise<void> {
  const learner = await requireLearner("/app/exam");
  const locale = await getLocale();
  let started = false;
  try {
    await startExam(learner, { locale });
    started = true;
  } catch (error) {
    // The exam closed meanwhile (another tab): E1 shows why.
    if (!(error instanceof PracticeError)) throw error;
  }
  revalidatePath("/[locale]/app", "layout");
  redirect({ href: started ? "/app/exam/run" : "/app/exam", locale });
}

const target = { attemptId: z.uuid(), itemId: z.string().min(1).max(64) };
const answerSchema = z.discriminatedUnion("kind", [
  z.object({ ...target, kind: z.literal("choice"), choice: z.number().int().min(0).max(9) }),
  z.object({ ...target, kind: z.literal("code"), code: z.string().max(100_000) }),
]);

export type ExamActionResult =
  | { ok: true; done: boolean }
  | { ok: false; error: "session" | "stale" | "limit" | "failed" };

/**
 * One answer, final (E2). The learner comes from the session; right or wrong is never told back. `stale`: the page
 * showed an item the attempt no longer asks (another tab answered it): the page reloads the current one.
 */
export async function answerExamAction(answer: ExamAnswer): Promise<ExamActionResult> {
  const caller = await currentCaller();
  if (!caller) return { ok: false, error: "session" };
  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success) return { ok: false, error: "failed" };
  try {
    const { done } = await answerExam({ userId: caller.userId }, parsed.data, { locale: await getLocale() });
    revalidatePath("/[locale]/app/exam/run", "page");
    if (done) revalidatePath("/[locale]/app", "layout");
    return { ok: true, done };
  } catch (error) {
    if (error instanceof DailyLimitError) return { ok: false, error: "limit" };
    if (error instanceof PracticeError && (error.code === "conflict" || error.code === "not_found")) {
      return { ok: false, error: "stale" };
    }
    if (error instanceof PracticeError) return { ok: false, error: "failed" };
    console.error(`[exam] answer failed (${error instanceof Error ? error.name : "error"})`);
    return { ok: false, error: "failed" };
  }
}
