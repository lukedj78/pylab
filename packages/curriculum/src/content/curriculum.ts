import type { ExamForm } from "../exam/index.ts";
import type { AiModule, Item, Lesson, ModuleProject, Objective } from "../types.ts";
import type { Band } from "../vocabulary.ts";
import type { CurriculumContent } from "./loader.ts";
import { examFormId } from "./schema.ts";

/**
 * The published curriculum of one release with the lookups every part of the app needs. It is what the services,
 * the paths, the learner model and the review logic read: content comes from the database (`createContentLoader`),
 * never from constants in the code. Items here carry their secret part (solution, hidden tests, right option): this
 * object lives on the server only, and what leaves it for a page goes through `clientItem`.
 */
export interface Curriculum extends CurriculumContent {
  getObjective(id: string): Objective | undefined;
  /** A practice item, by id. */
  getItem(id: string): Item | undefined;
  /** A lesson or a module project, by id: of the Python ladder or of the AI track. */
  getLesson(id: string): Lesson | ModuleProject | undefined;
  /** The AI module a published lesson or project belongs to, or undefined for a Python step. */
  aiModuleOf(stepId: string): AiModule | undefined;
  getExamItem(id: string): Item | undefined;
  getPlacementItem(id: string): Item | undefined;
  /** A version of a band's exam, or undefined when that band's exam is not written yet. */
  examForm(band: Band, version: number): ExamForm | undefined;
  /** Whether a band's exam exists (at least one form published). */
  hasExam(band: Band): boolean;
  /** A version of the AI track's exam (#20), or undefined when it is not written yet. */
  aiExamForm(version: number): ExamForm | undefined;
  /** Whether the AI track's exam exists (at least one form published). */
  hasAiExam(): boolean;
  /** The Python ladder's lessons and projects in path order, the order the learner meets them (not the AI track). */
  pathSteps(): readonly (Lesson | ModuleProject)[];
  /** The lesson after `id` on the path, or undefined at the end of the curriculum. */
  nextStep(id: string): Lesson | ModuleProject | undefined;
  /** The published version of an entry (an item, a lesson, an exam form...): what an attempt or a submission stores. */
  versionOf(id: string): number | undefined;
  /** The version of an exam form entry, `exam-p1-v2`. */
  formVersionOf(form: { band: string; version: number; track?: string }): number | undefined;
}

const byId = <T>(list: readonly T[], idOf: (value: T) => string) => new Map(list.map((value) => [idOf(value), value]));

const built = new WeakMap<CurriculumContent, Curriculum>();

/** The lookups over one release, built once per release (the loader hands out the same content until it changes). */
export function createCurriculum(content: CurriculumContent): Curriculum {
  const cached = built.get(content);
  if (cached) return cached;
  const objectives = byId(content.objectives, (o) => o.id);
  const items = byId(content.items, (i) => i.id);
  const examItems = byId(content.examItems, (i) => i.id);
  const placementItems = byId(content.placementItems, (i) => i.id);
  const steps: readonly (Lesson | ModuleProject)[] = content.modules.flatMap((m) => [...m.lessons, m.project]);
  const aiSteps = content.aiModules.flatMap((m) => [...m.lessons, ...(m.project ? [m.project] : [])]);
  const lessons = byId([...steps, ...aiSteps], (s) => s.id);
  const aiModuleOfStep = new Map(
    content.aiModules.flatMap((m) => [...m.lessons, ...(m.project ? [m.project] : [])].map((s) => [s.id, m] as const)),
  );
  const stepIndex = new Map(steps.map((step, index) => [step.id, index]));
  const pythonForms = content.examForms.filter((form) => form.track !== "ai");
  const aiForms = content.examForms.filter((form) => form.track === "ai");
  const bandsWithExam = new Set<Band>(pythonForms.map((form) => form.band));
  const curriculum: Curriculum = {
    ...content,
    getObjective: (id) => objectives.get(id),
    getItem: (id) => items.get(id),
    getLesson: (id) => lessons.get(id),
    aiModuleOf: (id) => aiModuleOfStep.get(id),
    getExamItem: (id) => examItems.get(id),
    getPlacementItem: (id) => placementItems.get(id),
    examForm: (band, version) => pythonForms.find((form) => form.band === band && form.version === version),
    hasExam: (band) => bandsWithExam.has(band),
    aiExamForm: (version) => aiForms.find((form) => form.version === version),
    hasAiExam: () => aiForms.length > 0,
    pathSteps: () => steps,
    nextStep(id) {
      const index = stepIndex.get(id);
      return index === undefined ? undefined : steps[index + 1];
    },
    versionOf: (id) => content.versions.get(id),
    formVersionOf: (form) => content.versions.get(examFormId(form)),
  };
  built.set(content, curriculum);
  return curriculum;
}
