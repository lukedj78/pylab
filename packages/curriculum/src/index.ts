import { P1_ITEMS } from "./p1/items/index.ts";
import { P1_MISTAKES } from "./p1/mistakes.ts";
import { P1_MODULES } from "./p1/modules.ts";
import { P1_OBJECTIVES } from "./p1/objectives.ts";
import { P2_ITEMS } from "./p2/items/index.ts";
import { P2_MISTAKES } from "./p2/mistakes.ts";
import { P2_MODULES } from "./p2/modules/index.ts";
import { P2_OBJECTIVES } from "./p2/objectives.ts";
import { P3_ITEMS } from "./p3/items/index.ts";
import { P3_MISTAKES } from "./p3/mistakes.ts";
import { P3_MODULES } from "./p3/modules/index.ts";
import { P3_OBJECTIVES } from "./p3/objectives.ts";
import { P4_ITEMS } from "./p4/items/index.ts";
import { P4_MISTAKES } from "./p4/mistakes.ts";
import { P4_MODULES } from "./p4/modules/index.ts";
import { P4_OBJECTIVES } from "./p4/objectives.ts";
import { P5_ITEMS } from "./p5/items/index.ts";
import { P5_MISTAKES } from "./p5/mistakes.ts";
import { P5_MODULES } from "./p5/modules/index.ts";
import { P5_OBJECTIVES } from "./p5/objectives.ts";
import type { Item, Lesson, Mistake, Module, ModuleProject, Objective } from "./types.ts";

export { AI_FIXTURE_ITEM } from "./ai-fixture.ts";
export { aiRecordingLeaks } from "./ai-recordings.ts";
export {
  buildContent,
  ContentError,
  type ContentLoader,
  type ContentLoaderOptions,
  type ContentRow,
  type ContentSource,
  type CurriculumContent,
  createContentLoader,
} from "./content/loader.ts";
export * from "./content/schema.ts";
export * from "./define.ts";
export { EXAM_FIXTURE_FORMS, EXAM_FIXTURE_PROJECT } from "./exam/fixture.ts";
export {
  EXAM_FORMS,
  EXAM_ITEMS,
  EXAM_PARTS,
  type ExamForm,
  type ExamPartNumber,
  examForm,
  getExamItem,
  hasExam,
} from "./exam/index.ts";
export { getPlacementItem, PLACEMENT_ITEMS } from "./placement/index.ts";
export type * from "./types.ts";
export * from "./vocabulary.ts";
export {
  P1_ITEMS,
  P1_MISTAKES,
  P1_MODULES,
  P1_OBJECTIVES,
  P2_ITEMS,
  P2_MISTAKES,
  P2_MODULES,
  P2_OBJECTIVES,
  P3_ITEMS,
  P3_MISTAKES,
  P3_MODULES,
  P3_OBJECTIVES,
  P4_ITEMS,
  P4_MISTAKES,
  P4_MODULES,
  P4_OBJECTIVES,
  P5_ITEMS,
  P5_MISTAKES,
  P5_MODULES,
  P5_OBJECTIVES,
};

/** Every objective, in path order. */
export const OBJECTIVES: readonly Objective[] = [
  ...P1_OBJECTIVES,
  ...P2_OBJECTIVES,
  ...P3_OBJECTIVES,
  ...P4_OBJECTIVES,
  ...P5_OBJECTIVES,
];
/** Every module, in path order. */
export const MODULES: readonly Module[] = [...P1_MODULES, ...P2_MODULES, ...P3_MODULES, ...P4_MODULES, ...P5_MODULES];
/** The practice item bank. */
export const ITEMS: readonly Item[] = [...P1_ITEMS, ...P2_ITEMS, ...P3_ITEMS, ...P4_ITEMS, ...P5_ITEMS];
/** Every beginner mistake that a fix_bug item can plant. */
export const MISTAKES: readonly Mistake[] = [
  ...P1_MISTAKES,
  ...P2_MISTAKES,
  ...P3_MISTAKES,
  ...P4_MISTAKES,
  ...P5_MISTAKES,
];

const objectivesById = new Map(OBJECTIVES.map((objective) => [objective.id, objective]));
const itemsById = new Map(ITEMS.map((item) => [item.id, item]));
const lessonsById = new Map<string, Lesson | ModuleProject>(
  MODULES.flatMap((module) => [...module.lessons, module.project].map((lesson) => [lesson.id, lesson] as const)),
);

export function getObjective(id: string): Objective | undefined {
  return objectivesById.get(id);
}

export function getItem(id: string): Item | undefined {
  return itemsById.get(id);
}

/** A lesson or a module project, by id. */
export function getLesson(id: string): Lesson | ModuleProject | undefined {
  return lessonsById.get(id);
}

/** Lessons and projects in path order, the order the learner meets them. */
export function pathSteps(): readonly (Lesson | ModuleProject)[] {
  return MODULES.flatMap((module) => [...module.lessons, module.project]);
}

/** The lesson after `id` on the path, or undefined at the end of the curriculum. */
export function nextStep(id: string): Lesson | ModuleProject | undefined {
  const steps = pathSteps();
  const index = steps.findIndex((step) => step.id === id);
  return index === -1 ? undefined : steps[index + 1];
}

/** The tests a learner may see: hidden tests stay on the server. */
export function visibleTests(item: Item): readonly { name: string; stdin?: string; stdout: string }[] {
  if (item.kind === "multiple_choice" || item.kind === "predict_output") return [];
  return item.tests.filter((test) => !("hidden" in test && test.hidden));
}
