import type { ExamForm } from "../exam/index.ts";
import type { Item } from "../types.ts";
import type { ContentData } from "./export.ts";
import type { ContentRow } from "./loader.ts";
import { examFormId } from "./schema.ts";

/** JSON with the keys of every object in order, so two values that mean the same print the same. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/**
 * An item with its tests in the order the database gives them back: visible tests first, then the hidden ones, each
 * group in its own order. (The repository may write a hidden test between visible ones; the order inside a group is
 * what a learner sees, and it is kept.)
 */
function normalizedItem(item: Item): Item {
  if (!("tests" in item)) return item;
  return { ...item, tests: [...item.tests.filter((t) => !t.hidden), ...item.tests.filter((t) => t.hidden)] };
}

export type ContentComparison = {
  readonly equal: boolean;
  /** Entries on each side, by kind. */
  readonly counts: Readonly<Record<string, { readonly published: number; readonly repository: number }>>;
  /** One line per entry that is missing, extra or different, and per list whose order differs. */
  readonly differences: readonly string[];
};

type Section = { name: string; entries: readonly { id: string; value: unknown }[] };

function sections(data: ContentData): Section[] {
  const items = (list: readonly Item[]) => list.map((item) => ({ id: item.id, value: normalizedItem(item) }));
  return [
    { name: "objectives", entries: data.objectives.map((o) => ({ id: o.id, value: o })) },
    { name: "mistakes", entries: data.mistakes.map((m) => ({ id: m.code, value: m })) },
    {
      name: "modules",
      entries: data.modules.map((m) => ({
        id: m.id,
        value: { ...m, lessons: m.lessons.map((l) => l.id), project: m.project.id },
      })),
    },
    {
      name: "lessons",
      entries: data.modules.flatMap((m) => [...m.lessons, m.project].map((l) => ({ id: l.id, value: l }))),
    },
    {
      name: "AI modules",
      entries: (data.aiModules ?? []).map((m) => ({
        id: m.id,
        value: { ...m, lessons: m.lessons.map((l) => l.id), project: m.project?.id ?? null },
      })),
    },
    {
      name: "AI lessons",
      entries: (data.aiModules ?? []).flatMap((m) =>
        [...m.lessons, ...(m.project ? [m.project] : [])].map((l) => ({ id: l.id, value: l })),
      ),
    },
    { name: "items", entries: items(data.items) },
    { name: "exam items", entries: items(data.examItems) },
    { name: "placement items", entries: items(data.placementItems) },
    {
      name: "exam forms",
      entries: data.examForms.map((f: ExamForm) => ({ id: examFormId(f), value: f })),
    },
  ];
}

/**
 * Whether the curriculum read back from the database is the one written in the repository, entry by entry: the same
 * entries in the same order, each equal in every field (solutions, hidden tests and right options included). This is
 * the check that proves an import lost nothing.
 */
export function compareContent(published: ContentData, repository: ContentData): ContentComparison {
  const differences: string[] = [];
  const counts: Record<string, { published: number; repository: number }> = {};
  const left = sections(published);
  const right = sections(repository);
  for (const [index, section] of right.entries()) {
    const other = left[index] as Section;
    counts[section.name] = { published: other.entries.length, repository: section.entries.length };
    const mine = new Map(other.entries.map((e) => [e.id, canonical(e.value)]));
    const theirs = new Map(section.entries.map((e) => [e.id, canonical(e.value)]));
    for (const [id, text] of theirs) {
      if (!mine.has(id)) differences.push(`${section.name}: ${id} is in the repository, not in the database`);
      else if (mine.get(id) !== text) differences.push(`${section.name}: ${id} differs`);
    }
    for (const id of mine.keys()) {
      if (!theirs.has(id)) differences.push(`${section.name}: ${id} is in the database, not in the repository`);
    }
    const sameOrder = canonical(other.entries.map((e) => e.id)) === canonical(section.entries.map((e) => e.id));
    if (!sameOrder && differences.length === 0) differences.push(`${section.name}: the order differs`);
  }
  return { equal: differences.length === 0, counts, differences };
}

/** A row as the import compares it with what the database holds: everything a published version may not change. */
export function rowFingerprint(row: ContentRow): string {
  return canonical({
    type: row.type,
    band: row.band,
    position: row.position,
    public: row.public,
    secret: row.secret ?? null,
  });
}
