import type { AiModule, Curriculum } from "@pylab/curriculum";
import type { PathStep } from "./index.ts";

/**
 * The "Python for AI" track (PRD Decisions 8, #13): a branch off the Python ladder at P3, with modules A1–A5 and then
 * the AI exam. Linear like a Python path: a lesson comes after the one before it, module after module. A5 is optional:
 * the AI exam opens once every required module (A1–A4) is done. A module with no lesson published yet is "in
 * preparation": it does not open, and the track waits there. Pure logic over the curriculum and the finished steps.
 */

/** What the AI track reads from the curriculum. */
export type AiTrackCurriculum = Pick<Curriculum, "aiModules">;

/** A published AI module's steps in order: its lessons, then its mini-project once it is written. */
export function aiModuleSteps(module: AiModule): readonly PathStep[] {
  return [...module.lessons, ...(module.project ? [module.project] : [])];
}

/** A module with no lesson published yet: shown "in preparation", it does not open. */
export function aiModuleInPreparation(module: AiModule): boolean {
  return module.lessons.length === 0;
}

/** Every step of the module is published (lessons as planned and the project) and finished. */
function aiModuleComplete(module: AiModule, completed: ReadonlySet<string>): boolean {
  const published = module.lessons.length === module.plan.lessons.length && module.project !== null;
  return published && aiModuleSteps(module).every((step) => completed.has(step.id));
}

/** Where an AI step sits: its module, its 1-based position among the module's planned steps, and how many there are. */
export interface AiStepPlace {
  readonly module: AiModule;
  readonly moduleIndex: number;
  readonly step: PathStep;
  /** 1-based, lessons then the project. */
  readonly position: number;
  /** The module's planned steps (lessons and project): "lesson 2 of 6" counts what is planned, not what is out. */
  readonly of: number;
}

/** How many steps a module will have: its planned lessons and its project. */
export function aiModuleLength(module: AiModule): number {
  return module.plan.lessons.length + 1;
}

/** The place of a published AI step, or null when the step is not on the AI track. */
export function aiPlaceOf(curriculum: AiTrackCurriculum, stepId: string): AiStepPlace | null {
  for (const [moduleIndex, module] of curriculum.aiModules.entries()) {
    const index = aiModuleSteps(module).findIndex((step) => step.id === stepId);
    if (index !== -1) {
      const step = aiModuleSteps(module)[index] as PathStep;
      return { module, moduleIndex, step, position: index + 1, of: aiModuleLength(module) };
    }
  }
  return null;
}

export type AiModuleStatus = "done" | "current" | "upcoming" | "preparing";

export interface AiModuleMap {
  readonly module: AiModule;
  readonly status: AiModuleStatus;
  readonly steps: readonly { readonly step: PathStep; readonly status: "done" | "current" | "upcoming" }[];
  /** Steps finished, out of the module's planned steps (`aiModuleLength`). */
  readonly done: number;
  readonly of: number;
}

export interface AiTrackMap {
  readonly modules: readonly AiModuleMap[];
  /** The first published step not done, in track order; null when there is none (all done, or the rest is not out). */
  readonly current: AiStepPlace | null;
  /** Every required module (all but the optional ones) is complete: the AI exam is open. */
  readonly examOpen: boolean;
  /** Every module is complete, the optional one included. */
  readonly allDone: boolean;
}

/**
 * The AI track as Percorso (N2), Today (N3b-B) and the opening screen (N4) draw it. Linear like `pathMap`: the first
 * published step not done is current. A module in preparation stops the line: nothing after it is current, since its
 * lessons come first. A5, optional, still comes in its turn after A4; the exam does not wait for it.
 */
export function aiTrackMap(curriculum: AiTrackCurriculum, completed: ReadonlySet<string>): AiTrackMap {
  let current: AiStepPlace | null = null;
  let blocked = false;
  const modules = curriculum.aiModules.map((module, moduleIndex): AiModuleMap => {
    const of = aiModuleLength(module);
    const preparing = aiModuleInPreparation(module);
    const steps = aiModuleSteps(module).map((step, index) => {
      if (completed.has(step.id)) return { step, status: "done" as const };
      if (!current && !blocked) {
        current = { module, moduleIndex, step, position: index + 1, of };
        return { step, status: "current" as const };
      }
      return { step, status: "upcoming" as const };
    });
    const done = steps.filter((entry) => entry.status === "done").length;
    // A module part written (lessons still to come) holds the line too once its published steps are done.
    if (!preparing && !aiModuleComplete(module, completed) && done === steps.length) blocked = true;
    if (preparing) blocked = true;
    const status: AiModuleStatus = preparing
      ? "preparing"
      : aiModuleComplete(module, completed)
        ? "done"
        : steps.some((entry) => entry.status === "current") || done > 0
          ? "current"
          : "upcoming";
    return { module, status, steps, done, of };
  });
  const required = modules.filter((entry) => !entry.module.optional);
  return {
    modules,
    current,
    examOpen: required.length > 0 && required.every((entry) => entry.status === "done"),
    allDone: modules.length > 0 && modules.every((entry) => entry.status === "done"),
  };
}

/** The modules the AI exam needs: every module that is not optional (A1–A4). */
export function aiExamModules(curriculum: AiTrackCurriculum): readonly AiModule[] {
  return curriculum.aiModules.filter((module) => !module.optional);
}
