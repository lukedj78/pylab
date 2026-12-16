import {
  type Band,
  type Construct,
  type Curriculum,
  fillTemplate,
  type Item,
  type Lesson,
  type ModuleProject,
  normalizeOutput,
} from "@pylab/curriculum";
import type { RunRequest, RunResult } from "@pylab/sandbox";
import type { ExampleInput, ExampleResult } from "@pylab/sandbox/server";
import { gradingRequest } from "./sandbox.ts";

/**
 * The content checks (#7): what CI used to check on the real curriculum, run by the app on a release before it is
 * published and on demand from the admin. They run the programs PyLab writes itself (reference solutions, starting
 * code, buggy programs, predicted outputs, lesson examples) on the trusted runner, never in the sandbox.
 *
 * A report names ids, checks and statuses only: never a program, a test, an expected or an actual output, so it can be
 * shown in the admin and printed in a log.
 */

/** The runner the checks need: the trusted runner of `@pylab/sandbox/server` (or a fake one in tests). */
export interface ContentCheckRunner {
  run(request: RunRequest): Promise<RunResult>;
  /** The constructs each program uses (`null` when it does not parse), with the harness's `ast` rules. */
  constructs(sources: readonly string[]): Promise<readonly (readonly string[] | null)[]>;
  /** One run of a program, with the traceback's last line exactly as Python prints it. */
  example(input: ExampleInput): Promise<ExampleResult>;
}

export const CONTENT_CHECKS = [
  /** The reference solution passes every test, hidden ones included, with its `requires` and recorded responses. */
  "reference_passes",
  /** The starting code (starter, buggy program, template left blank) fails at least one test. */
  "start_fails",
  /** A fix_bug item changes one to four lines. */
  "small_fix",
  /** The key of a predict_output item is what the program prints, and no other option is. */
  "predicted_output",
  /** A lesson's example prints what the lesson says, and fails with the error it says. */
  "lesson_example",
  /**
   * Nothing is used before the lesson that introduces it (exams: before the end of their band), and no construct is
   * introduced twice.
   */
  "linear_path",
  /** The starter of an exercise with `requires` does not already use every required construct. */
  "requires_teeth",
  /** An exam exercise whose solution opens a file requires `open` and `with`. */
  "file_requires",
] as const;
export type ContentCheckName = (typeof CONTENT_CHECKS)[number];

export interface ContentProblem {
  /** The item, lesson or program the problem is about: `ex-p1-03`, `p1-m1-l2 example`, `ex-p2-14 starter`. */
  readonly id: string;
  readonly check: ContentCheckName;
  /** What was seen: a status, an exception class, counts or construct names. Never code or output. */
  readonly detail: string;
}

export interface ContentCheckReport {
  readonly ok: boolean;
  readonly problems: readonly ContentProblem[];
  /** How much was checked: programs run and programs scanned. */
  readonly runs: number;
  readonly scanned: number;
  readonly ms: number;
}

export interface ContentCheckOptions {
  /**
   * Run the programs of these items and lessons only: what a publish of a few entries needs. The path rules (a scan,
   * cheap) always look at everything, because a change to a lesson can break items far after it. Default: everything.
   */
  only?: ReadonlySet<string>;
  /** Programs run at the same time. Default 8. A run that times out with others is tried again alone. */
  concurrency?: number;
}

type CodeItem = Extract<Item, { kind: "code_exercise" | "fix_bug" | "complete_line" }>;

/** The program that must pass the tests: the reference solution (in its template, for complete_line). */
function referenceProgram(item: CodeItem): string {
  return item.kind === "complete_line" ? fillTemplate(item.template, item.solution) : item.solution;
}

/** The program the learner starts from. */
function startingProgram(item: CodeItem): string {
  if (item.kind === "complete_line") return fillTemplate(item.template, "pass");
  return item.kind === "fix_bug" ? item.code : item.starter;
}

/** What went wrong in a run, without anything the program printed. */
function runDetail(result: RunResult): string {
  if (result.status !== "ok" && result.status !== "error") return result.status;
  const passed = result.tests.filter((test) => test.passed).length;
  const errorType = result.error?.type ?? result.tests.find((test) => !test.passed && test.errorType)?.errorType;
  if (errorType) return `error (${errorType}), ${passed}/${result.tests.length} tests pass`;
  if (result.missing.length > 0 && passed === result.tests.length) return `missing (${result.missing.join(", ")})`;
  return `wrong output, ${passed}/${result.tests.length} tests pass`;
}

async function pool<T>(items: readonly T[], concurrency: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const width = Number.isFinite(concurrency) && concurrency >= 1 ? Math.floor(concurrency) : 1;
  const lanes = Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await work(item);
    }
  });
  await Promise.all(lanes);
}

/** A program run and what its result must show. */
interface RunCheck {
  readonly id: string;
  readonly check: ContentCheckName;
  readonly request: RunRequest;
  /** null when the result is right, else what was seen. */
  readonly verdict: (result: RunResult) => string | null;
}

/** A program scanned for its constructs, and the rule it must keep. */
interface ScanCheck {
  readonly id: string;
  readonly source: string;
  readonly allowed: ReadonlySet<string>;
}

function itemRunChecks(item: Item): RunCheck[] {
  if (item.kind === "multiple_choice") return [];
  if (item.kind === "predict_output") {
    return [
      {
        id: item.id,
        check: "predicted_output",
        request: { code: item.code, cases: [{ name: "run", stdin: item.stdin, stdout: "" }] },
        verdict: (result) => {
          if (result.status !== "ok" && result.status !== "error") return result.status;
          const printed = normalizeOutput(result.tests[0]?.stdout ?? "");
          const matching = item.options.filter((option) => option === printed).length;
          if (item.options[item.answer] !== printed) return "the key is not what the program prints";
          return matching === 1 ? null : `${matching} options match what the program prints`;
        },
      },
    ];
  }
  const checks: RunCheck[] = [
    {
      id: item.id,
      check: "reference_passes",
      request: gradingRequest(item, referenceProgram(item)),
      verdict: (result) => (result.allPassed ? null : runDetail(result)),
    },
    {
      id: item.id,
      check: "start_fails",
      // Output alone: a starter that misses a required construct but prints the right thing is `requires_teeth`'s job.
      request: { ...gradingRequest(item, startingProgram(item)), requires: undefined },
      // A timeout or the memory cap is a failure (an endless countdown), a run with no answer is not.
      verdict: (result) =>
        result.status === "crashed"
          ? "crashed"
          : result.tests.length > 0 && result.tests.every((test) => test.passed)
            ? "the starting code passes"
            : null,
    },
  ];
  return checks;
}

/** A lesson's example, run once: it prints what the lesson says and fails with the error it shows, if any. */
async function lessonExampleProblem(lesson: Lesson, runner: ContentCheckRunner): Promise<ContentProblem | null> {
  const { code, stdin, stdout, error, ai } = lesson.discover.example;
  const id = `${lesson.id} example`;
  let detail: string | null;
  try {
    const result = await runner.example({ code, stdin, ...(ai?.length ? { ai: [...ai] } : {}) });
    if (result.status !== "ok") detail = result.status;
    else if (result.error !== (error ?? null)) {
      detail = result.error ? `raises ${result.error.split(":")[0]}` : "does not raise the error it shows";
    } else detail = normalizeOutput(result.stdout) === stdout ? null : "prints something else";
  } catch (failure) {
    detail = `crashed (${failure instanceof Error ? failure.name : "unknown"})`;
  }
  return detail ? { id, check: "lesson_example", detail } : null;
}

function smallFixProblem(item: Item): ContentProblem | null {
  if (item.kind !== "fix_bug") return null;
  const buggy = item.code.split("\n");
  const fixed = item.solution.split("\n");
  let changed = 0;
  for (let i = 0; i < Math.max(buggy.length, fixed.length); i++) if (buggy[i] !== fixed[i]) changed++;
  // Moving one line (a reset inside a loop, a wrong branch order) changes at most four lines.
  return changed > 0 && changed <= 4 ? null : { id: item.id, check: "small_fix", detail: `${changed} lines change` };
}

/** Every program the path shows or expects, in path order, with the constructs introduced so far. */
function pathScans(curriculum: Curriculum): ScanCheck[] {
  const scans: ScanCheck[] = [];
  const introduced = new Set<Construct>();
  // The AI track branches off after P3: its programs may use what P1–P3 introduced, never a P4 or P5 construct.
  const throughP3 = new Set(
    curriculum.modules.filter((module) => ["P1", "P2", "P3"].includes(module.band)).flatMap((module) => module.lessons),
  );
  const aiIntroduced = new Set<Construct>();
  const aiSteps = curriculum.aiModules.flatMap((module) => [
    ...module.lessons,
    ...(module.project ? [module.project] : []),
  ]);
  const steps: { step: Lesson | ModuleProject; ai: boolean }[] = [
    ...curriculum.pathSteps().map((step) => ({ step, ai: false })),
    ...aiSteps.map((step) => ({ step, ai: true })),
  ];
  for (const { step, ai } of steps) {
    if (!ai && "discover" in step && throughP3.has(step)) {
      for (const construct of step.introduces) aiIntroduced.add(construct);
    }
    const into = ai ? aiIntroduced : introduced;
    if ("discover" in step) for (const construct of step.introduces) into.add(construct);
    const allowed = new Set<string>(into);
    if ("discover" in step) scans.push({ id: `${step.id} example`, source: step.discover.example.code, allowed });
    const ids = "discover" in step ? [...step.practice, ...step.check] : [step.item];
    for (const id of ids) {
      const item = curriculum.getItem(id);
      // The code of a lesson's multiple-choice question is not checked along the path (as in CI); an exam's is.
      if (item && item.kind !== "multiple_choice") scans.push(...itemScans(item, allowed));
    }
  }
  // Exams use what the lessons of their band and of the bands before it teach.
  const taught = new Map<Band, Set<string>>();
  const sofar = new Set<string>();
  for (const module of curriculum.modules) {
    for (const lesson of module.lessons) for (const construct of lesson.introduces) sofar.add(construct);
    taught.set(module.band, new Set(sofar));
  }
  for (const item of curriculum.examItems) scans.push(...itemScans(item, taught.get(item.band) ?? new Set()));
  return scans;
}

function itemScans(item: Item, allowed: ReadonlySet<string>): ScanCheck[] {
  switch (item.kind) {
    case "multiple_choice":
      return item.code === undefined ? [] : [{ id: item.id, source: item.code, allowed }];
    case "predict_output":
      return [{ id: item.id, source: item.code, allowed }];
    case "complete_line":
      return [{ id: item.id, source: fillTemplate(item.template, item.solution), allowed }];
    case "fix_bug":
      return [
        { id: `${item.id} code`, source: item.code, allowed },
        { id: `${item.id} solution`, source: item.solution, allowed },
      ];
    case "code_exercise":
      return [
        { id: `${item.id} starter`, source: item.starter, allowed },
        { id: `${item.id} solution`, source: item.solution, allowed },
      ];
  }
}

/** The id a scanned or run program belongs to: `ex-p1-03 starter` belongs to `ex-p1-03`. */
const ownerOf = (id: string) => id.split(" ")[0] as string;

/**
 * Runs every content check on a curriculum (a published release, or the one a publish would make). Resolves to a
 * report; rejects only when the runner itself fails (a run that crashes is a problem of its item, not an error).
 */
export async function checkContent(
  curriculum: Curriculum,
  runner: ContentCheckRunner,
  options: ContentCheckOptions = {},
): Promise<ContentCheckReport> {
  const started = Date.now();
  const wanted = (id: string) => !options.only || options.only.has(ownerOf(id));
  const problems: ContentProblem[] = [];

  const items = [...curriculum.items, ...curriculum.placementItems, ...curriculum.examItems].filter((item) =>
    wanted(item.id),
  );
  const lessons = [
    ...curriculum.modules.flatMap((module) => module.lessons),
    ...curriculum.aiModules.flatMap((module) => module.lessons),
  ].filter((lesson) => wanted(lesson.id));

  for (const item of items) {
    const problem = smallFixProblem(item);
    if (problem) problems.push(problem);
  }

  // Programs: every check runs on its own, so one broken item never hides another. A run that timed out next to
  // others is tried again alone before it counts: the time limit covers all of an item's tests together.
  const runs = items.flatMap(itemRunChecks);
  const retry: RunCheck[] = [];
  const attempt = async (check: RunCheck, alone: boolean) => {
    let detail: string | null;
    try {
      const result = await runner.run(check.request);
      detail = check.verdict(result);
      if (detail && result.status === "timeout" && !alone) {
        retry.push(check);
        return;
      }
    } catch (error) {
      detail = `crashed (${error instanceof Error ? error.name : "unknown"})`;
    }
    if (detail) problems.push({ id: check.id, check: check.check, detail });
  };
  const concurrency = options.concurrency ?? 8;
  await pool(runs, concurrency, (check) => attempt(check, false));
  await pool(lessons, concurrency, async (lesson) => {
    const problem = await lessonExampleProblem(lesson, runner);
    if (problem) problems.push(problem);
  });
  for (const check of retry) await attempt(check, true);

  // The path's linearity, on every program it shows or expects: always all of them (see `only`).
  const lessonsIntroducing = new Map<string, string[]>();
  for (const lesson of curriculum.modules.flatMap((module) => module.lessons)) {
    for (const construct of lesson.introduces) {
      lessonsIntroducing.set(construct, [...(lessonsIntroducing.get(construct) ?? []), lesson.id]);
    }
  }
  for (const [construct, ids] of lessonsIntroducing) {
    if (ids.length > 1) {
      problems.push({ id: ids[1] as string, check: "linear_path", detail: `introduces ${construct} again` });
    }
  }
  const scans = pathScans(curriculum);
  const exercises = [...curriculum.items, ...curriculum.examItems].filter(
    (item): item is Extract<Item, { kind: "code_exercise" }> => item.kind === "code_exercise",
  );
  const found = await runner.constructs([
    ...scans.map((scan) => scan.source),
    ...exercises.flatMap((item) => [item.starter, item.solution]),
  ]);
  scans.forEach((scan, index) => {
    // Programs that do not parse are planted bugs or starters: their solutions are checked.
    const constructs = found[index];
    if (!constructs) return;
    const early = constructs.filter((construct) => !scan.allowed.has(construct));
    if (early.length > 0) {
      problems.push({ id: scan.id, check: "linear_path", detail: `uses ${early.join(", ")} before it is taught` });
    }
  });
  const examIds = new Set(curriculum.examItems.map((item) => item.id));
  exercises.forEach((item, index) => {
    const starter = found[scans.length + 2 * index] ?? [];
    const solution = found[scans.length + 2 * index + 1] ?? [];
    const requires = item.requires ?? [];
    // The sandbox fails a program that misses a required construct. If the starter already had them all, keeping the
    // starter and printing the expected output would pass without doing the exercise.
    if (requires.length > 0 && requires.every((construct) => starter.includes(construct))) {
      problems.push({
        id: item.id,
        check: "requires_teeth",
        detail: "the starter already uses every required construct",
      });
    }
    // A program that works with files must use the file (#116).
    if (
      examIds.has(item.id) &&
      solution.includes("open") &&
      !["open", "with"].every((c) => requires.includes(c as Construct))
    ) {
      problems.push({ id: item.id, check: "file_requires", detail: "requires must name open and with" });
    }
  });

  const order = new Map(CONTENT_CHECKS.map((check, index) => [check, index]));
  problems.sort((a, b) => a.id.localeCompare(b.id) || (order.get(a.check) ?? 0) - (order.get(b.check) ?? 0));
  return {
    ok: problems.length === 0,
    problems,
    runs: runs.length + lessons.length,
    scanned: found.length,
    ms: Date.now() - started,
  };
}
