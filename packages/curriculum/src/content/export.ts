import type { ContentRow, CurriculumContent } from "./loader.ts";
import { examFormId, splitItem } from "./schema.ts";

/**
 * The content of a curriculum without a release or versions: what the import writes and what a fixture holds. An
 * export written before the AI track has no `aiModules`: it reads as none.
 */
export type ContentData = Omit<CurriculumContent, "release" | "versions" | "aiModules"> & {
  readonly aiModules?: CurriculumContent["aiModules"];
};

/**
 * A curriculum as database rows (content_entries with their content_keys), the way the import script writes them:
 * every entry at `version`, an item split into its public part and its secret part, `position` the order within the
 * type. A lesson's position is its place on the whole path, so the path order survives the round trip.
 */
export function contentRowsOf(data: ContentData, version = 1): ContentRow[] {
  const rows: ContentRow[] = [];
  const add = (row: Omit<ContentRow, "version" | "secret"> & { secret?: unknown }): void => {
    rows.push({ version, secret: null, ...row });
  };
  for (const [position, o] of data.objectives.entries()) {
    add({ id: o.id, type: "objective", band: o.band, position, public: o });
  }
  for (const [position, m] of data.mistakes.entries()) {
    add({ id: m.code, type: "mistake", band: null, position, public: m });
  }
  const banks = [
    ["item", data.items],
    ["exam_item", data.examItems],
    ["placement_item", data.placementItems],
  ] as const;
  for (const [type, bank] of banks) {
    for (const [position, item] of bank.entries()) {
      const { public: shown, key } = splitItem(item);
      add({ id: item.id, type, band: item.band, position, public: shown, secret: key });
    }
  }
  let step = 0;
  for (const [position, module] of data.modules.entries()) {
    const { lessons, project, ...rest } = module;
    add({
      id: module.id,
      type: "module",
      band: module.band,
      position,
      public: { ...rest, lessons: lessons.map((l) => l.id), project: project.id },
    });
    for (const lesson of [...lessons, project]) {
      add({ id: lesson.id, type: "lesson", band: module.band, position: step++, public: lesson });
    }
  }
  // The AI track's modules come after the Python ones, as `module` entries of the band it branches from.
  for (const [index, module] of (data.aiModules ?? []).entries()) {
    const { lessons, project, ...rest } = module;
    add({
      id: module.id,
      type: "module",
      band: module.band,
      position: data.modules.length + index,
      public: { ...rest, lessons: lessons.map((l) => l.id), project: project?.id ?? null },
    });
    for (const lesson of [...lessons, ...(project ? [project] : [])]) {
      add({ id: lesson.id, type: "lesson", band: module.band, position: step++, public: lesson });
    }
  }
  for (const [position, form] of data.examForms.entries()) {
    add({ id: examFormId(form), type: "exam_form", band: form.band, position, public: form });
  }
  return rows;
}
