import type { ExamForm } from "../exam/index.ts";
import type { AiModule, Item, Lesson, Mistake, Module, ModuleProject, Objective } from "../types.ts";
import type { Band } from "../vocabulary.ts";
import {
  type AiModuleEntry,
  assembleItem,
  type ContentType,
  examFormId,
  isAiModuleEntry,
  isItemContentType,
  type ModuleEntry,
  PUBLIC_SCHEMAS,
  publicItemSchema,
} from "./schema.ts";

/** One published entry as the database gives it (content_entries joined with content_keys). */
export interface ContentRow {
  readonly id: string;
  readonly version: number;
  readonly type: ContentType;
  readonly band: Band | null;
  readonly position: number;
  readonly public: unknown;
  /** The secret part, for items; null for everything else. */
  readonly secret: unknown;
}

/**
 * Where the loader reads from: the database (@pylab/db `contentRepository`), or a fake in tests. This package does
 * not touch the database itself.
 */
export interface ContentSource {
  /** The newest release number, or null before the first publish. */
  latestRelease(): Promise<number | null>;
  /** Every published entry and the release they make up, read at once; null before the first publish. */
  loadPublished(): Promise<{ release: number; entries: readonly ContentRow[] } | null>;
}

/** The whole published curriculum of one release, in path order, with each entry's version. */
export interface CurriculumContent {
  readonly release: number;
  readonly objectives: readonly Objective[];
  readonly mistakes: readonly Mistake[];
  /** The Python ladder's modules (P1–P5), in path order. */
  readonly modules: readonly Module[];
  /** The "Python for AI" track's modules (A1–A5), in order: never part of a Python path. */
  readonly aiModules: readonly AiModule[];
  /** The practice bank. */
  readonly items: readonly Item[];
  readonly examItems: readonly Item[];
  readonly placementItems: readonly Item[];
  readonly examForms: readonly ExamForm[];
  /** The published version of each entry, by entry id: what an exam attempt or a submission stores. */
  readonly versions: ReadonlyMap<string, number>;
}

/** A release that does not hold together: every problem found, so one fix round is enough. */
export class ContentError extends Error {
  readonly problems: readonly string[];
  // No parameter property: Node runs this file with type stripping only (pnpm items:eval).
  constructor(problems: readonly string[]) {
    super(`invalid curriculum content: ${problems.slice(0, 10).join("; ")}${problems.length > 10 ? "; …" : ""}`);
    this.name = "ContentError";
    this.problems = problems;
  }
}

/**
 * Validates every entry with the same schemas the author console uses, puts each item back together from its two
 * parts, and checks that what refers to something finds it (a lesson's items, a module's lessons, an exam form's
 * items, an item's objective and mistake).
 */
export function buildContent(release: number, rows: readonly ContentRow[]): CurriculumContent {
  const problems: string[] = [];
  const ordered = [...rows].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const parsed = new Map<ContentType, { row: ContentRow; value: unknown }[]>();
  const seen = new Set<string>();
  for (const row of ordered) {
    const where = `${row.type} ${row.id} v${row.version}`;
    if (seen.has(row.id)) problems.push(`${where}: the id is published twice`);
    seen.add(row.id);
    const result = PUBLIC_SCHEMAS[row.type].safeParse(row.public);
    if (!result.success) {
      problems.push(
        `${where}: ${result.error.issues.map((i) => `${i.path.join(".") || "(root)"} ${i.message}`).join(", ")}`,
      );
      continue;
    }
    let value: unknown = result.data;
    if (isItemContentType(row.type)) {
      if (row.secret === null || row.secret === undefined) {
        problems.push(`${where}: no secret part`);
        continue;
      }
      try {
        value = assembleItem(publicItemSchema.parse(result.data), row.secret);
      } catch (error) {
        problems.push(`${where}: secret part: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
    } else if (row.secret !== null && row.secret !== undefined) {
      problems.push(`${where}: only items have a secret part`);
    }
    const id = entryId(row.type, value);
    if (id !== row.id) problems.push(`${where}: the content says its id is ${id}`);
    const band = (value as { band?: Band }).band;
    if (band !== undefined && band !== row.band)
      problems.push(`${where}: band ${row.band} in the row, ${band} in the content`);
    const list = parsed.get(row.type) ?? [];
    list.push({ row, value });
    parsed.set(row.type, list);
  }

  const of = <T>(type: ContentType) => (parsed.get(type) ?? []).map((entry) => entry.value as T);
  const objectives = of<Objective>("objective");
  const mistakes = of<Mistake>("mistake");
  const items = of<Item>("item");
  const examItems = of<Item>("exam_item");
  const placementItems = of<Item>("placement_item");
  const examForms = of<ExamForm>("exam_form");
  const lessons = new Map(of<Lesson | ModuleProject>("lesson").map((lesson) => [lesson.id, lesson]));

  const objectiveIds = new Set(objectives.map((objective) => objective.id));
  const mistakeCodes = new Set(mistakes.map((mistake) => mistake.code));
  const itemIds = new Set(items.map((item) => item.id));
  const examItemIds = new Set(examItems.map((item) => item.id));

  // Practice items only: placement and exam items name the area they sample and may plant a mistake of their own.
  for (const item of items) {
    if (!objectiveIds.has(item.objective)) problems.push(`item ${item.id}: no objective ${item.objective}`);
    if (item.kind === "fix_bug" && !mistakeCodes.has(item.mistake)) {
      problems.push(`item ${item.id}: no mistake ${item.mistake}`);
    }
  }
  for (const lesson of lessons.values()) {
    const refs = "item" in lesson ? [lesson.item] : [...lesson.practice, ...lesson.check];
    for (const id of refs) if (!itemIds.has(id)) problems.push(`lesson ${lesson.id}: no practice item ${id}`);
    for (const id of lesson.objectives) {
      if (!objectiveIds.has(id)) problems.push(`lesson ${lesson.id}: no objective ${id}`);
    }
  }
  for (const form of examForms) {
    for (const id of [...Object.values(form.items).flat(), ...(form.project ? [form.project] : [])]) {
      if (!examItemIds.has(id)) problems.push(`${examFormId(form)}: no exam item ${id}`);
    }
  }

  const used = new Set<string>();
  const modules: Module[] = [];
  const aiModules: AiModule[] = [];
  const moduleEntries = of<ModuleEntry | AiModuleEntry>("module");
  for (const entry of moduleEntries.filter(isAiModuleEntry)) {
    const planned = [...entry.objectives, ...[...entry.plan.lessons, entry.plan.project].flatMap((s) => s.objectives)];
    for (const id of new Set(planned)) {
      if (!objectiveIds.has(id)) problems.push(`module ${entry.id}: no objective ${id}`);
    }
    const ids = [...entry.lessons, ...(entry.project ? [entry.project] : [])];
    for (const id of ids) {
      if (used.has(id)) problems.push(`module ${entry.id}: lesson ${id} is in two modules`);
      used.add(id);
    }
    const missing = ids.filter((id) => !lessons.has(id));
    if (missing.length > 0) {
      problems.push(`module ${entry.id}: no lesson ${missing.join(", ")}`);
      continue;
    }
    const lessonSteps = entry.lessons.map((id) => lessons.get(id) as Lesson | ModuleProject);
    const project = entry.project ? (lessons.get(entry.project) as Lesson | ModuleProject) : null;
    if (lessonSteps.some((step) => "item" in step) || (project && !("item" in project))) {
      problems.push(`module ${entry.id}: lessons and project are mixed up`);
      continue;
    }
    for (const step of [...lessonSteps, ...(project ? [project] : [])]) {
      for (const id of step.objectives) {
        if (!entry.objectives.includes(id)) problems.push(`lesson ${step.id}: objective ${id} is not of ${entry.id}`);
      }
    }
    aiModules.push({ ...entry, lessons: lessonSteps as Lesson[], project: project as ModuleProject | null });
  }
  for (const entry of moduleEntries.filter((e): e is ModuleEntry => !isAiModuleEntry(e))) {
    const steps = [...entry.lessons, entry.project].map((id) => {
      if (used.has(id)) problems.push(`module ${entry.id}: lesson ${id} is in two modules`);
      used.add(id);
      return lessons.get(id);
    });
    const missing = [...entry.lessons, entry.project].filter((_, i) => !steps[i]);
    if (missing.length > 0) {
      problems.push(`module ${entry.id}: no lesson ${missing.join(", ")}`);
      continue;
    }
    const lessonSteps = steps.slice(0, -1) as (Lesson | ModuleProject)[];
    const project = steps.at(-1) as Lesson | ModuleProject;
    if (lessonSteps.some((step) => "item" in step) || !("item" in project)) {
      problems.push(`module ${entry.id}: lessons and project are mixed up`);
      continue;
    }
    modules.push({ ...entry, lessons: lessonSteps as Lesson[], project });
  }
  for (const id of lessons.keys()) if (!used.has(id)) problems.push(`lesson ${id}: in no module`);

  if (problems.length > 0) throw new ContentError(problems);
  return {
    release,
    objectives,
    mistakes,
    modules,
    aiModules,
    items,
    examItems,
    placementItems,
    examForms,
    versions: new Map(ordered.map((row) => [row.id, row.version])),
  };
}

/** The id an entry's content gives itself, to check it against the row's. */
function entryId(type: ContentType, value: unknown): string {
  if (type === "exam_form") return examFormId(value as ExamForm);
  if (type === "mistake") return (value as Mistake).code;
  return (value as { id: string }).id;
}

export interface ContentLoaderOptions {
  /**
   * How long a copy in memory is trusted before the release number is asked again (default 30 s). Within that time
   * no request touches the database for content.
   */
  readonly checkEveryMs?: number;
  readonly now?: () => number;
  /**
   * Called when a refresh fails while an older release is in memory: the old one keeps being served (a broken
   * publish or a database hiccup never takes pages down) and the next check comes after `checkEveryMs`.
   */
  readonly onError?: (error: unknown) => void;
  /**
   * With nothing in memory yet, how long a failed first load is answered with the same error before it is tried
   * again (default 5 s), so a database outage at a cold start does not cost a full load per request.
   */
  readonly retryAfterMs?: number;
}

export interface ContentLoader {
  /** The published curriculum: from memory, or loaded once when the release number has changed. */
  get(): Promise<CurriculumContent>;
  /** Ask for the release number on the next `get`, without waiting (after a publish from this instance). */
  expire(): void;
}

/**
 * One per server instance. The content (about 400 KB today) is loaded once per release and kept in memory; between
 * loads, at most one cheap query (the release number) every `checkEveryMs`. Concurrent calls share one refresh.
 */
export function createContentLoader(source: ContentSource, options: ContentLoaderOptions = {}): ContentLoader {
  const checkEveryMs = options.checkEveryMs ?? 30_000;
  const now = options.now ?? Date.now;
  let current: CurriculumContent | undefined;
  let checkedAt = Number.NEGATIVE_INFINITY;
  let pending: Promise<CurriculumContent> | undefined;
  /** A release that failed to build while an older one is served: not loaded again until a newer one appears. */
  let broken: number | undefined;
  /** The last failure while nothing is in memory, and when it happened. */
  let failure: { error: unknown; at: number } | undefined;
  const retryAfterMs = options.retryAfterMs ?? 5_000;

  async function refresh(): Promise<CurriculumContent> {
    try {
      const latest = await source.latestRelease();
      if (current && (latest === current.release || latest === broken)) {
        checkedAt = now();
        return current;
      }
      const loaded = await source.loadPublished();
      if (!loaded) throw new ContentError(["nothing is published yet"]);
      try {
        current = buildContent(loaded.release, loaded.entries);
      } catch (error) {
        if (current) broken = loaded.release;
        throw error;
      }
      checkedAt = now();
      failure = undefined;
      return current;
    } catch (error) {
      if (!current) {
        failure = { error, at: now() };
        throw error;
      }
      options.onError?.(error);
      checkedAt = now();
      return current;
    }
  }

  return {
    get() {
      if (current && now() - checkedAt < checkEveryMs) return Promise.resolve(current);
      if (!current && failure && now() - failure.at < retryAfterMs) return Promise.reject(failure.error);
      pending ??= refresh().finally(() => {
        pending = undefined;
      });
      return pending;
    },
    expire() {
      checkedAt = Number.NEGATIVE_INFINITY;
      failure = undefined;
    },
  };
}
