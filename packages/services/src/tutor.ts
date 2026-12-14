import { type AiPurpose, aiCall } from "@pylab/agent-kit";
import { getItem, getLesson, getObjective, type Item, type Localized, MISTAKES, visibleTests } from "@pylab/curriculum";
import { getDb, hintRepository, lessonProgressRepository, MAX_HINTS } from "@pylab/db";
import { explainCommonError } from "@pylab/feedback";
import { lessonPages, pathOfStep, placeOf } from "@pylab/paths";
import { generateText } from "ai";
import { trackProductEvent } from "./analytics.ts";
import type { Learner } from "./learner.ts";
import { PracticeError, type PracticeOptions } from "./practice.ts";
import { consumeTutorMessage, DailyLimitError, type QuotaOptions } from "./usage-limits.ts";

/**
 * The tutor's two "alone" actions in practice (PRD §Tabella di autorità): a graded hint (US-10) and a traceback in
 * plain words (US-9), plus the one "ask first" action, the solution. Haiku at low effort (`hint`,
 * `traceback_explain` in AI_CALLS), one `[ai-spend]` line per call from the metered model, the per-person daily cap
 * before any call. The common errors are explained from a static map with no model; without a model (no key, an
 * outage) the hints come from the curriculum. A model never sees the hidden tests and never decides correctness.
 */

export type Lang = "en" | "it";

/** One model call: the system rules and the prompt in, the text out. Replaced in tests and evals. */
export type TutorModel = (input: { purpose: AiPurpose; system: string; prompt: string }) => Promise<string>;

export const defaultTutorModel: TutorModel = async ({ purpose, system, prompt }) => {
  const call = aiCall(purpose);
  const { text } = await generateText({
    model: call.model,
    maxOutputTokens: call.maxOutputTokens,
    providerOptions: call.providerOptions,
    instructions: call.system(system),
    prompt,
    maxRetries: 1,
  });
  return text.trim();
};

export type TutorOptions = PracticeOptions & QuotaOptions & { model?: TutorModel };

function codeItemIn(lessonId: string, itemId: string) {
  const path = pathOfStep(lessonId);
  const step = path ? placeOf(path, lessonId)?.step : undefined;
  if (!step) throw new PracticeError("not_found", `no lesson ${lessonId}`);
  if (!lessonPages(step).some((page) => page.kind === "item" && page.itemId === itemId)) {
    throw new PracticeError("not_found", `item ${itemId} is not in lesson ${lessonId}`);
  }
  const item = getItem(itemId);
  if (!item || item.kind === "multiple_choice" || item.kind === "predict_output") {
    throw new PracticeError("bad_request", "hints are for code items");
  }
  return { item, step };
}

const language = (lang: Lang) => (lang === "it" ? "Italian" : "English");

/** Lines of the reference solution long enough to give it away if they appear in a hint. */
function solutionLines(solution: string): string[] {
  return solution
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length >= 8 && !line.startsWith("#"));
}

/** Whether a text gives the solution away: one of its significant lines, as written (spaces aside). */
export function revealsSolution(text: string, solution: string): boolean {
  const squash = (value: string) => value.replace(/\s+/g, "");
  const haystack = squash(text);
  return solutionLines(solution).some((line) => haystack.includes(squash(line)));
}

/** The curriculum's own hints, used when no model answers: the objective, then the lesson's rule, then the mistake. */
export function fallbackHint(item: Item, level: number, lessonRemember: Localized | null): Localized {
  const focus = getObjective(item.objective)?.focus;
  if (level <= 1) {
    return {
      en: `Think about what you need here${focus ? `: ${focus.en}` : ""}. Run your code and compare its output with the expected one.`,
      it: `Pensa a cosa ti serve qui${focus ? `: ${focus.it}` : ""}. Esegui il codice e confronta l'output con quello atteso.`,
    };
  }
  if (level === 2 && lessonRemember) {
    return { en: `Remember: ${lessonRemember.en}`, it: `Ricorda: ${lessonRemember.it}` };
  }
  const mistake = item.kind === "fix_bug" ? MISTAKES.find((entry) => entry.code === item.mistake) : undefined;
  if (mistake) return mistake.explanation;
  return {
    en: "Compare your output with the expected one line by line: the first difference tells you which line of your code to look at.",
    it: "Confronta il tuo output con quello atteso riga per riga: la prima differenza ti dice quale riga del tuo codice guardare.",
  };
}

const HINT_RULES = (level: number, lang: Lang) =>
  [
    "You are the PyLab tutor giving ONE graded hint on a beginner's Python practice exercise.",
    `This is hint ${level} of ${MAX_HINTS}. Hint 1: a question that points the way. Hint 2: the concept or tool to use.`,
    "Hint 3: where in their code to look and what is wrong there, without writing the fix.",
    "Never write the solution, a full line of it, or the code the learner should type. No code blocks.",
    "Do not decide whether their code is correct: the tests do. One to three short sentences.",
    `Answer in ${language(lang)}; Python names and keywords stay in English.`,
  ].join(" ");

/**
 * The next hint on a code item (at most three; a fourth request repeats the third level). Counted against the daily
 * tutor cap before anything runs; `hint_requested` with its level.
 */
export async function giveHint(
  learner: Learner,
  input: { lessonId: string; itemId: string; code: string; lang: Lang },
  options: TutorOptions = {},
): Promise<{ level: number; of: number; text: string; source: "model" | "fallback" }> {
  const db = options.db ?? getDb();
  const { item } = codeItemIn(input.lessonId, input.itemId);
  const quota = await consumeTutorMessage(learner, { ...options, db });
  if (!quota.allowed) throw new DailyLimitError("tutor_message", quota.limit);
  const level = await hintRepository.next(db, learner.userId, input.lessonId, item.id, options.now);
  await trackProductEvent("hint_requested", learner.userId, { itemId: item.id, level });
  const lesson = getLesson(input.lessonId);
  const remember = lesson ? lesson.remember : null;
  const fallback = fallbackHint(item, level, remember)[input.lang];
  const prompt = [
    `Exercise (${item.kind}): ${item.prompt.en}`,
    `Expected behaviour, from the visible tests: ${visibleTests(item)
      .map(
        (test) => `${test.stdin ? `input ${JSON.stringify(test.stdin)} → ` : ""}prints ${JSON.stringify(test.stdout)}`,
      )
      .join("; ")}`,
    `Reference solution, for you only (never show or paraphrase it line by line):\n${item.solution}`,
    `The learner's code now:\n${input.code.slice(0, 4_000)}`,
  ].join("\n\n");
  try {
    const text = await (options.model ?? defaultTutorModel)({
      purpose: "hint",
      system: HINT_RULES(level, input.lang),
      prompt,
    });
    if (!text || revealsSolution(text, item.solution))
      return { level, of: MAX_HINTS, text: fallback, source: "fallback" };
    return { level, of: MAX_HINTS, text, source: "model" };
  } catch (error) {
    console.warn(`[tutor] hint fell back to the curriculum (${error instanceof Error ? error.name : "error"})`);
    return { level, of: MAX_HINTS, text: fallback, source: "fallback" };
  }
}

const EXPLAIN_RULES = (lang: Lang) =>
  [
    "You are the PyLab tutor explaining a Python error to a beginner in plain words.",
    "Say in one or two short sentences what Python was trying to do on that line and what usually causes this error.",
    "Point to the cause; do not write the corrected line or the solution. No code blocks.",
    `Answer in ${language(lang)}; Python names and keywords stay in English.`,
  ].join(" ");

/**
 * A Python error in plain words (C3). The common errors come from the static map, free and without a model; the rest
 * from `traceback_explain`, within the daily tutor cap. The traceback is the learner's own code only.
 */
export async function explainError(
  learner: Learner,
  input: { code: string; error: { type: string; message: string; line: number | null; traceback: string }; lang: Lang },
  options: TutorOptions = {},
): Promise<{ text: string; source: "static" | "model" | "fallback" }> {
  const common = explainCommonError(input.error);
  if (common) return { text: common.explanation[input.lang], source: "static" };
  const db = options.db ?? getDb();
  const quota = await consumeTutorMessage(learner, { ...options, db });
  if (!quota.allowed) throw new DailyLimitError("tutor_message", quota.limit);
  const generic =
    input.lang === "it"
      ? `Python si è fermato con ${input.error.type}: rileggi la riga indicata e controlla i valori che usa.`
      : `Python stopped with ${input.error.type}: read the marked line again and check the values it uses.`;
  try {
    const text = await (options.model ?? defaultTutorModel)({
      purpose: "traceback_explain",
      system: EXPLAIN_RULES(input.lang),
      prompt: [
        `Error: ${input.error.type}: ${input.error.message}${input.error.line ? ` (line ${input.error.line})` : ""}`,
        `Traceback:\n${input.error.traceback.slice(0, 3_000)}`,
        `The learner's code:\n${input.code.slice(0, 4_000)}`,
      ].join("\n\n"),
    });
    return text ? { text, source: "model" } : { text: generic, source: "fallback" };
  } catch (error) {
    console.warn(`[tutor] explanation fell back (${error instanceof Error ? error.name : "error"})`);
    return { text: generic, source: "fallback" };
  }
}

/**
 * The solution of a practice item: only after the third hint, and only once the learner said yes to "Do you want to
 * see the solution? The exercise will not count as solved." (the page asks; this refuses before the third hint).
 * The item is marked as shown, so it never counts as solved.
 */
export async function revealSolution(
  learner: Learner,
  input: { lessonId: string; itemId: string },
  options: PracticeOptions = {},
): Promise<{ solution: string }> {
  const db = options.db ?? getDb();
  const { item } = codeItemIn(input.lessonId, input.itemId);
  const row = await lessonProgressRepository.get(db, learner.userId, input.lessonId);
  if ((row?.hints[item.id] ?? 0) < MAX_HINTS)
    throw new PracticeError("not_reachable", "the solution comes after the third hint");
  await lessonProgressRepository.markSolutionShown(db, learner.userId, input.lessonId, item.id, options.now);
  return { solution: item.solution };
}
