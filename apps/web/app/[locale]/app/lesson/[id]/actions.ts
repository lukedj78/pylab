"use server";

import type { AiRecording } from "@pylab/contracts";
import type { PublicRunResult } from "@pylab/sandbox";
import {
  advanceLesson,
  answerClosedItem,
  type BrowserRun,
  type CheckOutcome,
  checkPracticeCode,
  DailyLimitError,
  explainError,
  getModuleDone,
  giveHint,
  openTrackLesson,
  PracticeError,
  revealSolution,
  runOnServer,
} from "@pylab/services";
import { revalidatePath } from "next/cache";
import { currentCaller } from "@/lib/session";

/**
 * The lesson's server actions. Each one reads the learner from the verified session (never from its arguments) and
 * goes through @pylab/services. Failures come back as a code the page turns into words: `session` (signed out:
 * the session-expired dialog keeps the code), `limit` (the daily cap), `refused` (not allowed yet) or `failed`.
 */
export type ActionResult<T> = { ok: true; value: T } | { ok: false; error: "session" | "limit" | "refused" | "failed" };

async function guarded<T>(fn: (learner: { userId: string }) => Promise<T>): Promise<ActionResult<T>> {
  const caller = await currentCaller();
  if (!caller) return { ok: false, error: "session" };
  try {
    return { ok: true, value: await fn({ userId: caller.userId }) };
  } catch (error) {
    if (error instanceof DailyLimitError) return { ok: false, error: "limit" };
    if (error instanceof PracticeError) return { ok: false, error: "refused" };
    console.error(`[lesson] action failed (${error instanceof Error ? error.name : "error"})`);
    return { ok: false, error: "failed" };
  }
}

export async function advanceAction(lessonId: string, toStep: number) {
  const result = await guarded((learner) => advanceLesson(learner, lessonId, toStep));
  if (result.ok && result.value.completed) revalidatePath("/[locale]/app", "page");
  return result;
}

/**
 * The lesson is on screen: for a lesson of the AI track this opens the track (once, with `track_opened`). Called by the
 * page after it mounts, never while it is drawn, so a prefetched link opens nothing. Today shows the branch as started
 * from the next visit.
 */
export async function openLessonAction(lessonId: string) {
  const result = await guarded((learner) => openTrackLesson(learner, lessonId));
  if (result.ok && result.value) revalidatePath("/[locale]/app", "page");
  return result;
}

/** The summary of the module a just-finished project closes (board G4); null when the step does not close one. */
export async function moduleDoneAction(lessonId: string) {
  return guarded((learner) => getModuleDone(learner, lessonId));
}

export async function answerAction(lessonId: string, itemId: string, choice: number) {
  return guarded((learner) => answerClosedItem(learner, { lessonId, itemId, choice }));
}

export async function checkCodeAction(
  lessonId: string,
  itemId: string,
  code: string,
  browser: BrowserRun | null,
): Promise<ActionResult<CheckOutcome>> {
  return guarded((learner) => checkPracticeCode(learner, { lessonId, itemId, code, browser }));
}

export async function runOnServerAction(
  code: string,
  stdin?: string,
  ai?: AiRecording[],
): Promise<ActionResult<PublicRunResult>> {
  return guarded((learner) => runOnServer(learner, { code, stdin, ai }));
}

export type TutorError = { type: string; message: string; line: number | null; traceback: string };

export async function hintAction(lessonId: string, itemId: string, code: string, lang: "en" | "it") {
  return guarded((learner) => giveHint(learner, { lessonId, itemId, code, lang }));
}

/**
 * A traceback in plain words. With the exercise it came from, an explanation asked after two hints on it escalates
 * to a deeper model call (#55); the ids only select the learner's own hint count.
 */
export async function explainAction(
  code: string,
  error: TutorError,
  lang: "en" | "it",
  where?: { lessonId: string; itemId: string },
) {
  const ids =
    where && typeof where.lessonId === "string" && typeof where.itemId === "string" && where.lessonId.length <= 64
      ? { lessonId: where.lessonId, itemId: where.itemId.slice(0, 64) }
      : {};
  return guarded((learner) => explainError(learner, { code, error, lang, ...ids }));
}

export async function revealSolutionAction(lessonId: string, itemId: string) {
  return guarded((learner) => revealSolution(learner, { lessonId, itemId }));
}
