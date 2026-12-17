import {
  buildContent,
  type ContentComparison,
  type ContentData,
  type ContentRow,
  compareContent,
  contentRowsOf,
  createCurriculum,
  rowFingerprint,
} from "@pylab/curriculum";
import { contentRepository, type Db, type NewContentDraft } from "@pylab/db";
import {
  type ContentCheckReport,
  type ContentCheckRunner,
  type ContentProblem,
  checkContent,
} from "./content-check.ts";
import { keepOutcome } from "./content-outcome.ts";

/**
 * The import of the curriculum into the database (issue #207). It is the one door through which the content written in
 * the repository reaches the database, and it is careful about what it writes:
 *
 * - the content is built and checked with the same validators the app loads it with (`buildContent`: every schema, every
 *   reference) before anything is written;
 * - an empty database gets release 1, every entry at version 1, in one transaction: all of it or nothing;
 * - a database that already holds the same content is left alone;
 * - a database that holds different content is changed only with `republish`: a changed or new entry gets the next
 *   version and a new release, an unchanged one is not touched, and what the repository no longer has is reported but
 *   not retired (published versions never change; retiring is the author console's job);
 * - with `check` (the CLI always passes one), the release it would write goes through the content checks first (#7):
 *   any problem refuses the whole publish, with the reasons, and nothing is written.
 *
 * Written without parameter properties and with relative imports of nothing outside the workspace, so the script that
 * calls it runs with Node's type stripping.
 */

export type ImportOutcome =
  | { readonly action: "refused"; readonly release: number | null; readonly problems: readonly ContentProblem[] }
  | { readonly action: "imported"; readonly release: number; readonly entries: number }
  | { readonly action: "up_to_date"; readonly release: number }
  | { readonly action: "republished"; readonly release: number; readonly entries: number; readonly missing: string[] }
  | { readonly action: "differs"; readonly release: number; readonly changed: string[]; readonly missing: string[] }
  | {
      readonly action: "dry_run";
      readonly release: number | null;
      readonly entries: number;
      readonly changed: string[];
    };

export type ImportOptions = {
  /** Who is named on the release (the person or the script run). */
  publishedBy?: string;
  /** Allow a database that already holds other content to get a new release with the changes. */
  republish?: boolean;
  /** Check and report, write nothing. */
  dryRun?: boolean;
  note?: string;
  /**
   * Run the content checks (#7) on the release this import would write, on this runner (the trusted runner), and refuse
   * it on any problem. The programs of the new and changed entries run; the path rules look at everything.
   */
  check?: ContentCheckRunner;
};

const draftOf = (row: ContentRow, createdBy: string, version: number): NewContentDraft => ({
  id: row.id,
  version,
  type: row.type,
  band: row.band,
  position: row.position,
  public: row.public as Record<string, unknown>,
  ...(row.secret ? { secret: row.secret as Record<string, unknown> } : {}),
  createdBy,
});

export async function importContent(db: Db, data: ContentData, options: ImportOptions = {}): Promise<ImportOutcome> {
  const publishedBy = options.publishedBy ?? "import";
  const rows = contentRowsOf(data, 1);
  // Throws ContentError, naming every problem, before the database is touched.
  buildContent(1, rows);
  const published = await contentRepository.loadPublished(db);
  if (!published) {
    let checked: ContentCheckReport | null = null;
    if (options.check) {
      checked = await checkContent(createCurriculum(buildContent(1, rows)), options.check);
      if (!checked.ok) return { action: "refused", release: null, problems: checked.problems };
    }
    if (options.dryRun) return { action: "dry_run", release: null, entries: rows.length, changed: [] };
    const release = await contentRepository.importRelease(db, {
      drafts: rows.map((row) => draftOf(row, publishedBy, 1)),
      publishedBy,
      note: options.note ?? "Release 1: the curriculum as written in the repository",
    });
    if (checked) await keepOutcome(db, release, "full", checked);
    return { action: "imported", release, entries: rows.length };
  }
  const have = new Map(published.entries.map((entry) => [entry.id, entry]));
  const wanted = new Set(rows.map((row) => row.id));
  const changed = rows.filter((row) => {
    const current = have.get(row.id);
    return !current || rowFingerprint(current as ContentRow) !== rowFingerprint(row);
  });
  const missing = published.entries.filter((entry) => !wanted.has(entry.id)).map((entry) => entry.id);
  if (changed.length === 0) {
    return missing.length === 0
      ? { action: "up_to_date", release: published.release }
      : { action: "differs", release: published.release, changed: [], missing };
  }
  const ids = changed.map((row) => row.id);
  // What the next release would hold: the published entries that stay, and the changed ones. Entries the repository no
  // longer has stay published, so a change that leaves one orphaned (a lesson dropped from its module) is refused here,
  // before anything is written, instead of making the whole release unloadable.
  const replaced = new Set(ids);
  const next = buildContent(published.release + 1, [
    ...(published.entries as ContentRow[]).filter((entry) => !replaced.has(entry.id)),
    ...changed,
  ]);
  let checked: ContentCheckReport | null = null;
  if (options.check) {
    checked = await checkContent(createCurriculum(next), options.check, { only: replaced });
    if (!checked.ok) return { action: "refused", release: published.release, problems: checked.problems };
  }
  if (options.dryRun) return { action: "dry_run", release: published.release, entries: changed.length, changed: ids };
  if (!options.republish) return { action: "differs", release: published.release, changed: ids, missing };
  const release = await contentRepository.importRelease(db, {
    drafts: changed.map((row) => draftOf(row, publishedBy, (have.get(row.id)?.version ?? 0) + 1)),
    publishedBy,
    note: options.note ?? "Changes from the repository",
  });
  if (checked) await keepOutcome(db, release, "partial", checked);
  return { action: "republished", release, entries: changed.length, missing };
}

/**
 * The published release read back from the database as content data: what `content:export` writes to a file, so an
 * author can change it and publish it again with `content:import --republish` (until the author console, #211).
 */
export async function exportFromDatabase(
  db: Db,
): Promise<{ readonly release: number; readonly data: ContentData } | null> {
  const published = await contentRepository.loadPublished(db);
  if (!published) return null;
  const { release, versions: _versions, ...data } = buildContent(published.release, published.entries as ContentRow[]);
  return { release, data };
}

/** The published release read back from the database, compared entry by entry with `data`. */
export async function compareWithDatabase(
  db: Db,
  data: ContentData,
): Promise<ContentComparison & { readonly release: number | null }> {
  const published = await contentRepository.loadPublished(db);
  if (!published) {
    return { release: null, equal: false, counts: {}, differences: ["nothing is published in the database yet"] };
  }
  const read = createCurriculum(buildContent(published.release, published.entries as ContentRow[]));
  return { release: published.release, ...compareContent(read, data) };
}
