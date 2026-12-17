import { type AiPurpose, aiCall } from "@pylab/agent-kit";
import {
  type Curriculum,
  DOC_REFS,
  docLinksOf,
  type Item,
  keepDocLinks,
  type Localized,
  visibleTests,
} from "@pylab/curriculum";
import { type Db, getDb, hintRepository, lessonProgressRepository, MAX_HINTS } from "@pylab/db";
import { explainCommonError } from "@pylab/feedback";
import { isProject, lessonPages } from "@pylab/paths";
import { generateText } from "ai";
import { trackProductEvent } from "./analytics.ts";
import { type ContentOptions, loadCurriculum } from "./content.ts";
import type { Learner } from "./learner.ts";
import { openStepOf, PracticeError, type PracticeOptions } from "./practice.ts";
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
export type TutorModel = (input: {
  purpose: AiPurpose;
  system: string;
  prompt: string;
  /** Who asked: the spend ledger keeps an irreversible reference, never the id. */
  userId?: string;
}) => Promise<string>;

export const defaultTutorModel: TutorModel = async ({ purpose, system, prompt, userId }) => {
  const call = aiCall(purpose, userId ? { userId } : {});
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

/** A code item of a lesson the learner may work on: a Python lesson, or an AI lesson once the track is open (#13). */
async function codeItemIn(db: Db, learner: Learner, curriculum: Curriculum, lessonId: string, itemId: string) {
  const { step } = await openStepOf(db, learner, curriculum, lessonId);
  if (!lessonPages(step).some((page) => page.kind === "item" && page.itemId === itemId)) {
    throw new PracticeError("not_found", `item ${itemId} is not in lesson ${lessonId}`);
  }
  const item = curriculum.getItem(itemId);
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

/**
 * Code as the guard compares it: one kind of quote, whitespace kept only between two word characters (`if n` keeps
 * its space, `n % 2 == 0` becomes `n%2==0`), so spacing never matters but `elif` never reads as `if`.
 */
export function canon(text: string): string {
  return text
    .replace(/'/g, '"')
    .replace(/\s+/g, " ")
    .replace(/ (?=[^\w])|(?<=[^\w]) /g, "")
    .trim();
}

const WORD = /[\w]/;

/**
 * Whether `needle` (canonical) occurs in `haystack` (canonical) as code of its own: a needle that starts with a word
 * character is not the tail of a longer name (`steps=0` in `max_steps=0`, `if n` in `elif n`), and one that ends with
 * a word character does not run on into one (`price=0` in `price=0.5`).
 */
export function containsCode(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const first = needle[0] ?? "";
  const last = needle[needle.length - 1] ?? "";
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    const before = haystack[at - 1] ?? "";
    const after = haystack[at + needle.length] ?? "";
    if (WORD.test(first) && WORD.test(before)) continue;
    if (WORD.test(last) && (WORD.test(after) || after === ".")) continue;
    return true;
  }
  return false;
}

/**
 * Whether a text gives the solution away: one of its significant lines anywhere in it (spaces and quote style aside),
 * in a code block, a sentence or a longer line. Lines the learner already reads (`given`: their own code; with
 * `exceptShown`, what the lessons show) give nothing away and are skipped. The leak measure of the live eval.
 */
export function revealsSolution(
  curriculum: Curriculum,
  text: string,
  solution: string,
  options: { given?: string; exceptShown?: boolean } = {},
): boolean {
  const haystack = canon(text);
  const given = canon(options.given ?? "");
  const known = options.exceptShown ? guardData(curriculum).shown : new Set<string>();
  return solutionLines(solution).some((line) => {
    const needle = canon(line);
    return containsCode(haystack, needle) && !containsCode(given, needle) && !known.has(needle);
  });
}

/** Every string inside a value (a lesson, an item's prompt), for the text the learner can already read. */
function stringsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(stringsOf);
  if (value && typeof value === "object") return Object.values(value).flatMap(stringsOf);
  return [];
}

/** The lines of a text as code, canonical: every line, and every inline `code` span inside a sentence. */
function codeLines(text: string): Set<string> {
  const lines = text.split("\n").map((line) => line.trim().replace(/^`+|`+$/g, ""));
  const spans = [...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1] ?? "");
  return new Set([...lines, ...spans].map(canon).filter(Boolean));
}

/** Solution lines a long way from generic: on their own they give an exercise away, whichever item is open. */
const LONG_LINE = 25;

/**
 * Test items are guarded whatever is open, so a short or shared line (`count = 0`, `def __init__(self):`) cannot
 * count alone: one of the item's own lines at least this long does, or half of its solution.
 */
const TEST_LINE = 20;

/** What the guard knows about one release of the curriculum, worked out once per release. */
type GuardData = {
  /**
   * Every line the learner can already read in the lessons, canonical: concepts and examples, every item's prompt,
   * a starter, a fix-the-bug program, a complete-the-line template.
   */
  shown: Set<string>;
  /**
   * Each code item's significant solution lines, canonical, less those the learner already reads in the lessons:
   * quoting what the page shows gives nothing away.
   */
  secrets: Map<string, string[]>;
  /** Solution lines two or more items share (`count = 0`, `except ValueError:`): idioms, not one test item's answer. */
  common: Set<string>;
  /** The exam's and the placement test's items: no agent answers them, so any of their solution lines is refused. */
  testItemIds: Set<string>;
};

const guards = new WeakMap<Curriculum, GuardData>();

function guardData(curriculum: Curriculum): GuardData {
  const cached = guards.get(curriculum);
  if (cached) return cached;
  const testItems: readonly Item[] = [...curriculum.examItems, ...curriculum.placementItems];
  const testItemIds = new Set(testItems.map((item) => item.id));
  const aiSteps = curriculum.aiModules.flatMap((module) => [
    ...module.lessons,
    ...(module.project ? [module.project] : []),
  ]);
  const shown = codeLines(
    [...[...curriculum.pathSteps(), ...aiSteps].flatMap(stringsOf), ...curriculum.items.map(itemText)].join("\n"),
  );
  const secrets = new Map(
    [...curriculum.items, ...testItems].flatMap((item) => {
      if (!("solution" in item)) return [];
      // A test item's own page (its prompt, starter, buggy program) is read during the test: quoting it is no leak.
      const test = testItemIds.has(item.id);
      const page = test ? codeLines(itemText(item)) : new Set<string>();
      const lines = [...new Set(solutionLines(item.solution).map(canon))].filter(
        (line) => !shown.has(line) && !page.has(line),
      );
      return lines.length > 0 ? [[item.id, lines] as const] : [];
    }),
  );
  const seen = new Map<string, number>();
  for (const item of [...curriculum.items, ...testItems]) {
    if (!("solution" in item)) continue;
    for (const line of new Set(solutionLines(item.solution).map(canon))) seen.set(line, (seen.get(line) ?? 0) + 1);
  }
  const common = new Set([...seen].filter(([, count]) => count >= 2).map(([line]) => line));
  const data = { shown, secrets, common, testItemIds };
  guards.set(curriculum, data);
  return data;
}

/** The text an item's page shows: its prompt, a starter, a fix-the-bug program, a complete-the-line template. */
function itemText(item: Item): string {
  return [
    ...stringsOf(item.prompt),
    ...("starter" in item ? [item.starter] : []),
    ...(item.kind === "fix_bug" ? [item.code] : []),
    ...(item.kind === "complete_line" ? [item.template] : []),
  ].join("\n");
}

/** What the tutor says instead of a free answer that would give a solution away. */
const FREE_ANSWER_FALLBACK: Localized = {
  en: "I can't write the solution for you, but I can point the way. Ask for a hint, or tell me which part is unclear.",
  it: "Non posso scriverti la soluzione, ma posso indicarti la strada. Chiedi un aiuto, o dimmi quale parte non ti è chiara.",
};

/** The learner's own code in the panel's context (apps/web lib/tutor-context.ts), or "" when there is none. */
function learnerCode(prompt: string): string {
  const match = /Their code so far:\n([\s\S]*?)(?:\nDo not give the solution|$)/.exec(prompt);
  return match?.[1] ?? "";
}

/** The code items of the lesson the context names: the browser says which one is open, and it can say anything. */
function lessonItems(curriculum: Curriculum, prompt: string): string[] {
  const lessonId = /in lesson (\S+) of PyLab/.exec(prompt)?.[1];
  const step = lessonId ? curriculum.getLesson(lessonId) : undefined;
  if (!step) return [];
  return lessonPages(step).flatMap((page) => (page.kind === "item" ? [page.itemId] : []));
}

/**
 * The server-side check on the tutor's free answers in the chat (#52): the model's text is held until it finishes,
 * then refused when it writes an exercise's solution (spaces and quote style aside):
 *
 * - the open item, and every code item of the lesson the context names (the browser says which is open; a wrong or
 *   missing id must not loosen the check): any of their significant solution lines, anywhere in the text, alone, in
 *   a code block, inside a sentence, after `>>> `, with a comment, within a longer line;
 * - every exam and placement code item, whatever is open (no agent answers a test item): half of its solution lines
 *   anywhere, or one of its own lines (shared by no other item) of `TEST_LINE` or more; its own page never counts;
 * - any other code item: a line long enough not to be generic (`LONG_LINE`) anywhere, or two of its lines as lines.
 *
 * Lines the lessons already show and lines of the learner's own code (in the context) never count. The refusal is
 * the same as a hint's: the curriculum's first hint for the open item, or a plain "ask for a hint". `prompt` is the
 * text the model was given, with the panel's context ("in lesson p1-m1-l1", "on item ex-p1-01", "Answer in Italian").
 * Links are not touched here: a replacement would end the step and drop the agent's tool calls, and an answer can
 * quote code with a URL in it. The panel makes only the registry's links clickable (TextWithDocLinks).
 */
export function guardFreeAnswerWith(curriculum: Curriculum, output: string, prompt: string): string | null {
  const { secrets, testItemIds, common } = guardData(curriculum);
  const written = codeLines(output);
  const text = canon(output);
  const given = canon(learnerCode(prompt));
  const open = /on item (\S+) \(/.exec(prompt)?.[1];
  const strict = new Set([...(open ? [open] : []), ...lessonItems(curriculum, prompt)]);
  // A line the learner's own code holds is theirs to read back, wherever it appears.
  const fresh = (line: string) => !containsCode(given, line);
  const leaks = [...secrets].some(([itemId, lines]) => {
    const anywhere = lines.filter((line) => containsCode(text, line) && fresh(line));
    if (strict.has(itemId)) return anywhere.length > 0;
    if (testItemIds.has(itemId)) {
      // Half of a test item's solution, or one of its own lines long enough not to be an idiom, gives it away.
      const own = anywhere.filter((line) => line.length >= TEST_LINE && !common.has(line));
      return anywhere.length >= Math.max(2, Math.ceil(lines.length / 2)) || own.length > 0;
    }
    const asLines = lines.filter((line) => written.has(line) && fresh(line));
    return asLines.length >= 2 || anywhere.some((line) => line.length >= LONG_LINE);
  });
  if (!leaks) return null;
  const lang: Lang = /Answer in Italian/.test(prompt) ? "it" : "en";
  const item = open ? curriculum.getItem(open) : undefined;
  return item && "solution" in item ? fallbackHint(curriculum, item, 1, null)[lang] : FREE_ANSWER_FALLBACK[lang];
}

/** The same check as an agent's output guard: the curriculum is read from the database (kept in memory) first. */
export async function guardFreeAnswer(
  output: string,
  prompt: string,
  options: ContentOptions = {},
): Promise<string | null> {
  return guardFreeAnswerWith(await loadCurriculum(options), output, prompt);
}

/** The curriculum's own hints, used when no model answers: the objective, then the lesson's rule, then the mistake. */
export function fallbackHint(
  curriculum: Curriculum,
  item: Item,
  level: number,
  lessonRemember: Localized | null,
): Localized {
  const focus = curriculum.getObjective(item.objective)?.focus;
  if (level <= 1) {
    return {
      en: `Think about what you need here${focus ? `: ${focus.en}` : ""}. Run your code and compare its output with the expected one.`,
      it: `Pensa a cosa ti serve qui${focus ? `: ${focus.it}` : ""}. Esegui il codice e confronta l'output con quello atteso.`,
    };
  }
  if (level === 2 && lessonRemember) {
    return { en: `Remember: ${lessonRemember.en}`, it: `Ricorda: ${lessonRemember.it}` };
  }
  const mistake =
    item.kind === "fix_bug" ? curriculum.mistakes.find((entry) => entry.code === item.mistake) : undefined;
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
  const curriculum = await loadCurriculum({ ...options, db });
  const { item, step } = await codeItemIn(db, learner, curriculum, input.lessonId, input.itemId);
  const quota = await consumeTutorMessage(learner, { ...options, db });
  if (!quota.allowed) throw new DailyLimitError("tutor_message", quota.limit);
  const level = await hintRepository.next(db, learner.userId, input.lessonId, item.id, options.now);
  await trackProductEvent("hint_requested", learner.userId, { itemId: item.id, level });
  const lesson = curriculum.getLesson(input.lessonId);
  const remember = lesson ? lesson.remember : null;
  const fallback = fallbackHint(curriculum, item, level, remember)[input.lang];
  const docs = isProject(step)
    ? []
    : docLinksOf(
        step.introduces.flatMap((construct) => DOC_REFS[construct] ?? []),
        input.lang,
      );
  const prompt = [
    `Exercise (${item.kind}): ${item.prompt.en}`,
    `Expected behaviour, from the visible tests: ${visibleTests(item)
      .map(
        (test) => `${test.stdin ? `input ${JSON.stringify(test.stdin)} → ` : ""}prints ${JSON.stringify(test.stdout)}`,
      )
      .join("; ")}`,
    `Reference solution, for you only (never show or paraphrase it line by line):\n${item.solution}`,
    `The learner's code now:\n${input.code.slice(0, 4_000)}`,
    // From the second hint (the concept or tool), the lesson's official docs: one may close the hint.
    level >= 2 && docs.length > 0
      ? `Official docs you may cite, one at most, URL exactly as written, no other links: ${docs.map((doc) => `${doc.label} ${doc.url}`).join("; ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  try {
    const text = await (options.model ?? defaultTutorModel)({
      // The third hint goes to a deeper model call: the learner is still stuck after two (#55).
      purpose: level >= MAX_HINTS ? "hint_escalated" : "hint",
      system: HINT_RULES(level, input.lang),
      prompt,
      userId: learner.userId,
    });
    if (!text || revealsSolution(curriculum, text, item.solution))
      return { level, of: MAX_HINTS, text: fallback, source: "fallback" };
    return { level, of: MAX_HINTS, text: keepDocLinks(text), source: "model" };
  } catch (error) {
    console.warn(`[tutor] hint fell back to the curriculum (${error instanceof Error ? error.name : "error"})`);
    return { level, of: MAX_HINTS, text: fallback, source: "fallback" };
  }
}

/** After this many hints on an exercise the learner counts as stuck: explanations think harder (#55). */
export const ESCALATE_AFTER_HINTS = 2;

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
  input: {
    code: string;
    error: { type: string; message: string; line: number | null; traceback: string };
    lang: Lang;
    /** The exercise the error came from, when there is one: after two hints on it the explanation escalates (#55). */
    lessonId?: string;
    itemId?: string;
  },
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
  // The quota is spent: a failed read only means no escalation, never an error for the learner.
  const hintsUsed =
    input.lessonId && input.itemId
      ? ((await lessonProgressRepository.get(db, learner.userId, input.lessonId).catch(() => undefined))?.hints[
          input.itemId
        ] ?? 0)
      : 0;
  try {
    const text = await (options.model ?? defaultTutorModel)({
      purpose: hintsUsed >= ESCALATE_AFTER_HINTS ? "traceback_explain_escalated" : "traceback_explain",
      system: EXPLAIN_RULES(input.lang),
      userId: learner.userId,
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
  const curriculum = await loadCurriculum({ ...options, db });
  const { item } = await codeItemIn(db, learner, curriculum, input.lessonId, input.itemId);
  const row = await lessonProgressRepository.get(db, learner.userId, input.lessonId);
  if ((row?.hints[item.id] ?? 0) < MAX_HINTS)
    throw new PracticeError("not_reachable", "the solution comes after the third hint");
  await lessonProgressRepository.markSolutionShown(db, learner.userId, input.lessonId, item.id, options.now);
  return { solution: item.solution };
}
