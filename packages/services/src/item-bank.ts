import { roleCan } from "@pylab/auth/access";
import { type Curriculum, fillTemplate, type Item } from "@pylab/curriculum";
import type { Db } from "@pylab/db";
import type { RunStatus, SandboxRunner } from "@pylab/sandbox";
import { loadCurriculum } from "./content.ts";
import { type ContentCheckReport, type ContentCheckRunner, checkContent } from "./content-check.ts";
import { keepOutcome } from "./content-outcome.ts";
import { type AdminActor, NotAllowedError } from "./invites.ts";
import { gradingRequest, trustedRunner } from "./sandbox.ts";

/**
 * The item bank for the admin pages (I3): a read-only list for editors, and for authors a console that runs an item's
 * reference solution against its tests, and "Check everything", the content checks on the published release (#7).
 * Both run on the trusted runner, not in the sandbox: reference solutions are PyLab's own code. Only the practice bank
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
};

export type ItemBankPage = { rows: ItemBankRow[]; total: number; matching: number };

const rowOf = (item: Item): ItemBankRow => ({
  id: item.id,
  title: { en: item.title.en, it: item.title.it },
  band: item.band,
  kind: item.kind,
  tests: isCodeItem(item) ? item.tests.length : 0,
  runnable: isCodeItem(item),
});

/** The practice items, in bank order; `search` matches the id or a title in either language, without case. */
export async function listItemBank(
  actor: Pick<AdminActor, "role">,
  { search = "", curriculum }: { search?: string; curriculum?: Curriculum } = {},
): Promise<ItemBankPage> {
  if (!roleCan(actor.role, { itemBank: ["read"] })) throw new NotAllowedError();
  const term = search.trim().toLowerCase().slice(0, 100);
  const rows = (await loadCurriculum({ curriculum })).items.map(rowOf);
  const matching = term
    ? rows.filter((r) => [r.id, r.title.en, r.title.it].some((text) => text.toLowerCase().includes(term)))
    : rows;
  return { rows: matching, total: rows.length, matching: matching.length };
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
  const result = await (runner ?? trustedRunner()).run(gradingRequest(item, code));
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
 * every lesson, on the trusted runner. The report names ids and checks, never code or tests. Authors only.
 */
export async function checkPublishedContent(
  actor: Pick<AdminActor, "role">,
  runner?: ContentCheckRunner,
  curriculum?: Curriculum,
  /** With a database, the outcome is kept (the Overview reads it); `userId` says who ran it. */
  keep?: { db: Db; userId: string },
): Promise<ContentCheckReport & { release: number }> {
  if (!roleCan(actor.role, { itemBank: ["author"] })) throw new NotAllowedError();
  const published = await loadCurriculum({ curriculum });
  const report = await checkContent(published, runner ?? trustedRunner());
  if (keep) await keepOutcome(keep.db, published.release, "full", report, { userId: keep.userId });
  return { ...report, release: published.release };
}
