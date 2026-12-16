import { roleCan } from "@pylab/auth/access";
import { type Curriculum, fillTemplate, type Item } from "@pylab/curriculum";
import { contentCheckRepository, contentRepository, type Db, getDb } from "@pylab/db";
import type { RunStatus, SandboxRunner } from "@pylab/sandbox";
import { loadCurriculum } from "./content.ts";
import { type ContentCheckReport, type ContentCheckRunner, checkContent } from "./content-check.ts";
import { keepOutcome } from "./content-outcome.ts";
import { type AdminActor, NotAllowedError } from "./invites.ts";
import { draftCheckRunner, gradingRequest, trustedRunner } from "./sandbox.ts";

/**
 * The item bank for the admin pages (I3): a read-only list for editors, and for authors a console that runs an item's
 * reference solution against its tests, and "Check everything", the content checks on the published release (#7).
 * Both run on the trusted runner, not in the sandbox: reference solutions are PyLab's own code. What an author API key
 * wrote (#8) is the exception: nobody reviewed it, so it runs in the sandbox. Only the practice bank
 * is listed: placement and exam items stay out of reach until their moment (DESIGN §Riservatezza).
 */

type CodeItem = Extract<Item, { kind: "code_exercise" | "fix_bug" | "complete_line" }>;

const isCodeItem = (item: Item): item is CodeItem =>
  item.kind === "code_exercise" || item.kind === "fix_bug" || item.kind === "complete_line";

export type ItemBankRow = {
  id: string;
  title: { en: string; it: string };
  band: string;
  kind: string;
  /** How many tests the item has; 0 for items answered by choice. */
  tests: number;
  /** Whether the console can run it: code items only. */
  runnable: boolean;
  /** Whether the latest full content check named it; null when no full check has run (or no database was given). */
  failing: boolean | null;
};

export type ItemBankPage = {
  rows: ItemBankRow[];
  total: number;
  matching: number;
  bands: string[];
  checkedAt: Date | null;
};

const rowOf = (item: Item, failing: ReadonlySet<string> | null): ItemBankRow => ({
  id: item.id,
  title: { en: item.title.en, it: item.title.it },
  band: item.band,
  kind: item.kind,
  tests: isCodeItem(item) ? item.tests.length : 0,
  runnable: isCodeItem(item),
  failing: failing ? failing.has(item.id) : null,
});

/** The practice items, in bank order; `search` matches the id or a title in either language, without case. */
export async function listItemBank(
  actor: Pick<AdminActor, "role">,
  {
    search = "",
    band,
    failingOnly = false,
    db,
    curriculum,
  }: { search?: string; band?: string; failingOnly?: boolean; db?: Db; curriculum?: Curriculum } = {},
): Promise<ItemBankPage> {
  if (!roleCan(actor.role, { itemBank: ["read"] })) throw new NotAllowedError();
  const term = search.trim().toLowerCase().slice(0, 100);
  band = band?.slice(0, 100);
  const items = (await loadCurriculum({ curriculum })).items;
  // Problems are named `ex-p1-03` or `ex-p1-03 starter`: the first word is the item.
  const fullRun = db ? await contentCheckRepository.latestFull(db) : null;
  const failing = fullRun ? new Set(fullRun.problems.map((p) => p.id.split(" ")[0] as string)) : null;
  const rows = items.map((item) => rowOf(item, failing));
  const matching = rows.filter(
    (r) =>
      (!term || [r.id, r.title.en, r.title.it].some((text) => text.toLowerCase().includes(term))) &&
      (!band || r.band === band) &&
      (!failingOnly || r.failing === true),
  );
  return {
    rows: matching,
    total: rows.length,
    matching: matching.length,
    bands: [...new Set(rows.map((r) => r.band))].sort(),
    checkedAt: fullRun?.ranAt ?? null,
  };
}

/** The reference solution of a practice code item, as the console runs it. Authors only; never shown to learners. */
export async function referenceSolution(
  actor: Pick<AdminActor, "role">,
  itemId: string,
  curriculum?: Curriculum,
): Promise<string | null> {
  if (!roleCan(actor.role, { itemBank: ["author"] })) throw new NotAllowedError();
  const item = (await loadCurriculum({ curriculum })).getItem(itemId);
  if (!item || !isCodeItem(item)) return null;
  return item.kind === "complete_line" ? fillTemplate(item.template, item.solution) : item.solution;
}

export type ItemRunTest = {
  name: string;
  passed: boolean;
  hidden: boolean;
  /** For a failure: what the test expected and what the reference solution printed. Authors only. */
  expected?: string;
  received?: string;
};

export type ItemRunReport = {
  itemId: string;
  status: RunStatus;
  tests: ItemRunTest[];
  allPassed: boolean;
  /** Constructs the item requires that the reference solution does not use. */
  missing: string[];
  durationMs: number;
  /** The reference solution's own error, when it raised one. */
  error: string | null;
};

/** Runs the reference solution of a practice code item against all its tests, hidden ones included. Authors only. */
export async function runItemReference(
  actor: Pick<AdminActor, "role">,
  itemId: string,
  runner?: SandboxRunner,
  curriculum?: Curriculum,
): Promise<ItemRunReport | null> {
  if (!roleCan(actor.role, { itemBank: ["author"] })) throw new NotAllowedError();
  const item = (await loadCurriculum({ curriculum })).getItem(itemId);
  if (!item || !isCodeItem(item)) return null;
  const code = item.kind === "complete_line" ? fillTemplate(item.template, item.solution) : item.solution;
  const byKey = !runner && !curriculum && (await contentRepository.keyAuthoredPublished(getDb())).has(item.id);
  const result = await (runner ?? (byKey ? draftCheckRunner() : trustedRunner())).run(gradingRequest(item, code));
  const tests = item.tests.map((test): ItemRunTest => {
    const run = result.tests.find((r) => r.name === test.name);
    const passed = run?.passed === true;
    return {
      name: test.name,
      passed,
      hidden: test.hidden === true,
      ...(passed ? {} : { expected: test.stdout.trimEnd(), received: (run?.stdout ?? "").trimEnd() }),
    };
  });
  return {
    itemId: item.id,
    status: result.status,
    tests,
    allPassed: result.allPassed,
    missing: result.missing,
    durationMs: result.durationMs,
    error: result.error ? `${result.error.type}: ${result.error.message}` : null,
  };
}

/**
 * "Check everything" (#7): the content checks on the published release, every bank (exams and placement included) and
 * every lesson. PyLab's own content runs on the trusted runner; what an author API key wrote and published (#8) runs in
 * the sandbox, since no person reviewed it. The report names ids and checks, never code or tests. Authors only.
 */
export async function checkPublishedContent(
  actor: Pick<AdminActor, "role">,
  runner?: ContentCheckRunner,
  curriculum?: Curriculum,
  { sandbox, keyAuthored }: { sandbox?: ContentCheckRunner; keyAuthored?: ReadonlySet<string> } = {},
  /** With a database, the outcome is kept (the Overview reads it); `userId` says who ran it. */
  keep?: { db: Db; userId: string },
): Promise<ContentCheckReport & { release: number }> {
  const report = await checkEverything(actor, runner, curriculum, { sandbox, keyAuthored });
  if (keep) await keepOutcome(keep.db, report.release, "full", report, { userId: keep.userId });
  return report;
}

async function checkEverything(
  actor: Pick<AdminActor, "role">,
  runner: ContentCheckRunner | undefined,
  curriculum: Curriculum | undefined,
  { sandbox, keyAuthored }: { sandbox?: ContentCheckRunner; keyAuthored?: ReadonlySet<string> },
): Promise<ContentCheckReport & { release: number }> {
  if (!roleCan(actor.role, { itemBank: ["author"] })) throw new NotAllowedError();
  const published = await loadCurriculum({ curriculum });
  const fromKeys =
    keyAuthored ?? (curriculum ? new Set<string>() : await contentRepository.keyAuthoredPublished(getDb()));
  if (fromKeys.size === 0) {
    return { ...(await checkContent(published, runner ?? trustedRunner())), release: published.release };
  }
  const everything = [
    ...published.items,
    ...published.placementItems,
    ...published.examItems,
    ...published.modules.flatMap((module) => module.lessons),
    ...published.aiModules.flatMap((module) => module.lessons),
  ].map((entry) => entry.id);
  const ours = new Set(everything.filter((id) => !fromKeys.has(id)));
  // The path scan (Python `ast`, which parses and never runs a program) stays on the trusted runner, over everything.
  const [trusted, sandboxed] = await Promise.all([
    checkContent(published, runner ?? trustedRunner(), { only: ours }),
    checkContent(published, sandbox ?? draftCheckRunner(), { only: new Set(fromKeys), scan: false, concurrency: 4 }),
  ]);
  const problems = [...trusted.problems, ...sandboxed.problems].sort(
    (a, b) => a.id.localeCompare(b.id) || a.check.localeCompare(b.check),
  );
  return {
    ok: problems.length === 0,
    problems,
    runs: trusted.runs + sandboxed.runs,
    scanned: trusted.scanned,
    ms: Math.max(trusted.ms, sandboxed.ms),
    release: published.release,
  };
}
