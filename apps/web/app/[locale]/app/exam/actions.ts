"use server";

import {
  answerExam,
  assessFinalProject,
  DailyLimitError,
  type ExamAnswer,
  type ExamAssessment,
  getExamAssessment,
  type Learner,
  modelRubricAssessor,
  PracticeError,
  startExam,
} from "@pylab/services";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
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

/** The request's `maxDuration` (300 s) less a margin for the response and the grading's last writes. */
const ASSESSMENT_WINDOW_MS = 280_000;

export type ExamActionResult =
  | { ok: true; done: boolean; assessing?: boolean }
  | { ok: false; error: "session" | "stale" | "limit" | "failed" };

/**
 * Asks the assessor for the final project's rubric after the response is sent (#166): the hand-in never waits for
 * it, and the page follows it (`examAssessmentAction`). Best effort: the services hold the attempt's lease, so a
 * second start (another tab, the page's retry) asks nothing while this one runs, and a grading cut short is taken
 * over once its lease ends.
 *
 * The work after the response shares the request's `maxDuration` (300 s, run/page.tsx), counted from `startedAt`: no
 * assessor call starts that could not end in time; the page starts the rest in a new request.
 */
async function assessInBackground(learner: Learner, locale: string, startedAt: number) {
  const deadline = new Date(startedAt + ASSESSMENT_WINDOW_MS);
  after(async () => {
    try {
      await assessFinalProject(learner, {}, { locale, assessor: modelRubricAssessor, deadline });
    } catch (error) {
      console.error(`[exam] the assessment failed (${error instanceof Error ? error.name : "error"})`);
    }
  });
}

/**
 * One answer, final (E2). The learner comes from the session; right or wrong is never told back. `stale`: the page
 * showed an item the attempt no longer asks (another tab answered it): the page reloads the current one.
 */
export async function answerExamAction(answer: ExamAnswer): Promise<ExamActionResult> {
  const startedAt = Date.now();
  const caller = await currentCaller();
  if (!caller) return { ok: false, error: "session" };
  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success) return { ok: false, error: "failed" };
  try {
    const locale = await getLocale();
    const learner = { userId: caller.userId };
    const { done, assessing } = await answerExam(learner, parsed.data, { locale });
    revalidatePath("/[locale]/app/exam/run", "page");
    if (done) revalidatePath("/[locale]/app", "layout");
    if (assessing) await assessInBackground(learner, locale, startedAt);
    return { ok: true, done, ...(assessing ? { assessing } : {}) };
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

export type AssessmentPoll =
  | { ok: true; state: ExamAssessment["state"]; retryAt: string | null }
  /** Nothing is being assessed any more: the result is ready (or the attempt is gone). */
  | { ok: true; state: "decided" }
  | { ok: false; error: "session" | "failed" };

/**
 * E2 after the project's hand-in (#166): where the assessment stands, read every few seconds by the page. Never a
 * verdict: once decided, the page goes to the result.
 */
export async function examAssessmentAction(): Promise<AssessmentPoll> {
  const caller = await currentCaller();
  if (!caller) return { ok: false, error: "session" };
  try {
    const assessment = await getExamAssessment({ userId: caller.userId }, { locale: await getLocale() });
    if (!assessment) {
      revalidatePath("/[locale]/app", "layout");
      return { ok: true, state: "decided" };
    }
    return { ok: true, state: assessment.state, retryAt: assessment.retryAt?.toISOString() ?? null };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/**
 * Starts the assessment again (#166): by itself when nobody is asking (the grading started at the hand-in did not run)
 * or when the retry time of an unanswered try is reached, or on "Try again now". A grading already under way is left
 * to finish.
 */
export async function retryAssessmentAction(): Promise<{ ok: boolean }> {
  const startedAt = Date.now();
  const caller = await currentCaller();
  if (!caller) return { ok: false };
  await assessInBackground({ userId: caller.userId }, await getLocale(), startedAt);
  return { ok: true };
}
