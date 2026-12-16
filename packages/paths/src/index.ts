import { type Band, type LearningPath, learningPathSchema, pathBands } from "@pylab/contracts";
import type { Curriculum, Lesson, Module, ModuleProject } from "@pylab/curriculum";

/**
 * @pylab/paths — the learning paths (PRD §Solution overview, 4): P1→P2, P2→P3, P3→P4, P4→P5, each one band step,
 * and the last one, P5 (`P5_TOP`), which closes the scale. Built from the curriculum. A path is the modules of its
 * starting band in curriculum order, then the level exam (the P5 exam completes the scale instead of promoting).
 * Linear: a lesson comes after the one before it. Pure logic; the services store the path in use
 * (`user_profiles.current_path`).
 */

export const PATHS: readonly LearningPath[] = learningPathSchema.options;

/** What the paths read from the curriculum: its modules, as published (the database holds the content). */
export type PathCurriculum = Pick<Curriculum, "modules">;

/** A lesson or a module's mini-project: one step of the path. */
export type PathStep = Lesson | ModuleProject;

/** The path that starts at a band: P1 → P1_P2, P5 → P5_TOP (the last one: no band above it). */
export function pathForBand(band: Band): LearningPath {
  const path = PATHS.find((candidate) => pathBands(candidate).from === band);
  if (!path) throw new Error(`no path starts at ${band}`);
  return path;
}

/** The modules a path is made of: those of its starting band, in curriculum order. */
export function pathModules(curriculum: PathCurriculum, path: LearningPath): readonly Module[] {
  const { from } = pathBands(path);
  return curriculum.modules.filter((module) => module.band === from);
}

/** A module's steps in order: its lessons, then its mini-project. */
export function moduleSteps(module: Module): readonly PathStep[] {
  return [...module.lessons, module.project];
}

/** Every step of the path in order. */
export function pathSteps(curriculum: PathCurriculum, path: LearningPath): readonly PathStep[] {
  return pathModules(curriculum, path).flatMap(moduleSteps);
}

/** Whether the path has any content yet (P1, P2 and P3 are written; later bands arrive lot by lot). */
export function pathHasContent(curriculum: PathCurriculum, path: LearningPath): boolean {
  return pathModules(curriculum, path).length > 0;
}

/**
 * Where a learner starts when the path their level points to has no lessons yet: the nearest earlier path that has
 * some (a P4 or P5 estimate starts on P3→P4), and P1→P2 when none has.
 */
export function nearestPathWithContent(curriculum: PathCurriculum, path: LearningPath): LearningPath {
  for (let index = PATHS.indexOf(path); index >= 0; index--) {
    const candidate = PATHS[index];
    if (candidate && pathHasContent(curriculum, candidate)) return candidate;
  }
  return "P1_P2";
}

export function isProject(step: PathStep): step is ModuleProject {
  return "item" in step;
}

/** Where a step sits: its module, its 1-based position in the module and the module's length. */
export interface StepPlace {
  readonly path: LearningPath;
  readonly module: Module;
  readonly moduleIndex: number;
  readonly step: PathStep;
  /** 1-based, lessons then the project. */
  readonly position: number;
  readonly of: number;
}

/** The place of a step on a path, or null when the step is not on it. */
export function placeOf(curriculum: PathCurriculum, path: LearningPath, stepId: string): StepPlace | null {
  const modules = pathModules(curriculum, path);
  for (const [moduleIndex, module] of modules.entries()) {
    const steps = moduleSteps(module);
    const index = steps.findIndex((step) => step.id === stepId);
    if (index !== -1) {
      return { path, module, moduleIndex, step: steps[index] as PathStep, position: index + 1, of: steps.length };
    }
  }
  return null;
}

/** The path a step belongs to, from the module's band. */
export function pathOfStep(curriculum: PathCurriculum, stepId: string): LearningPath | null {
  for (const path of PATHS) if (placeOf(curriculum, path, stepId)) return path;
  return null;
}

export type StepStatus = "done" | "current" | "upcoming";
export type ModuleStatus = "done" | "current" | "upcoming";

export interface ModuleMap {
  readonly module: Module;
  readonly status: ModuleStatus;
  readonly steps: readonly { readonly step: PathStep; readonly status: StepStatus }[];
  readonly done: number;
}

export interface PathMap {
  readonly path: LearningPath;
  readonly modules: readonly ModuleMap[];
  /** The first step not done, in path order; null once every step is done (the exam is next). */
  readonly current: StepPlace | null;
  readonly done: number;
  readonly total: number;
}

/**
 * The path as Today (C1) and the Path page (D1) draw it: every module and step with its status. Linear: the first
 * step not done is current, everything after it upcoming, even if a later lesson was opened by going back and forth.
 */
export function pathMap(curriculum: PathCurriculum, path: LearningPath, completed: ReadonlySet<string>): PathMap {
  let current: StepPlace | null = null;
  let done = 0;
  let total = 0;
  const modules = pathModules(curriculum, path).map((module, moduleIndex): ModuleMap => {
    const steps = moduleSteps(module).map((step, index) => {
      total += 1;
      if (completed.has(step.id)) {
        done += 1;
        return { step, status: "done" as const };
      }
      if (!current) {
        current = { path, module, moduleIndex, step, position: index + 1, of: moduleSteps(module).length };
        return { step, status: "current" as const };
      }
      return { step, status: "upcoming" as const };
    });
    const moduleDone = steps.filter((entry) => entry.status === "done").length;
    const status: ModuleStatus =
      moduleDone === steps.length ? "done" : steps.some((entry) => entry.status === "current") ? "current" : "upcoming";
    return { module, status, steps, done: moduleDone };
  });
  return { path, modules, current, done, total };
}

/** One page of a lesson: the concept (or a project's brief), then one item per page. */
export type LessonPage =
  | { readonly kind: "concept" }
  | {
      readonly kind: "item";
      readonly phase: "practice" | "check" | "project";
      readonly itemId: string;
      readonly number: number;
    };

/**
 * The fixed flow of a lesson (PRD §Principio guida): the concept with a runnable example, three exercises that get
 * harder, then the check. A module's project is its brief, then its one larger exercise.
 */
export function lessonPages(step: PathStep): readonly LessonPage[] {
  if (isProject(step)) return [{ kind: "concept" }, { kind: "item", phase: "project", itemId: step.item, number: 1 }];
  return [
    { kind: "concept" },
    ...step.practice.map((itemId, index) => ({
      kind: "item" as const,
      phase: "practice" as const,
      itemId,
      number: index + 1,
    })),
    ...step.check.map((itemId, index) => ({
      kind: "item" as const,
      phase: "check" as const,
      itemId,
      number: index + 1,
    })),
  ];
}

export * from "./ai.ts";
