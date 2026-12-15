import type { Localized } from "@pylab/curriculum";
import { getDb, lessonProgressRepository } from "@pylab/db";
import { isProject, moduleSteps, pathMap, pathOfStep, placeOf } from "@pylab/paths";
import { loadCurriculum } from "./content.ts";
import type { Learner } from "./learner.ts";
import type { PracticeOptions } from "./practice.ts";

/** A module of the path as the trail draws it. */
export interface TrailModule {
  readonly id: string;
  readonly title: Localized;
  readonly status: "done" | "current" | "upcoming";
  /** How much of the module is done, 0–100: the line of the trail up to the lesson reached. */
  readonly fill: number;
}

/** The end of a module (board G4): what was done, what the learner can do now, and what comes next. */
export interface ModuleDone {
  readonly module: { readonly id: string; readonly title: Localized };
  /** One tile per step, the project last. */
  readonly steps: readonly { readonly id: string; readonly project: boolean }[];
  readonly lessons: number;
  readonly exercises: number;
  readonly minutes: number;
  /** Hints asked plus solutions shown across the module. */
  readonly helpsUsed: number;
  /** "Ora sai fare": the module's objectives, in the curriculum's own words. */
  readonly canDo: readonly Localized[];
  readonly path: string;
  readonly trail: readonly TrailModule[];
  /** The module that comes next; null when this was the last one of the path (the exam is next). */
  readonly next: {
    readonly id: string;
    readonly title: Localized;
    readonly lessons: number;
    readonly firstStep: string;
  } | null;
}

/**
 * The summary of the module a finished step closes, or null when the step is not the last of its module or the module
 * is not fully done. Nothing here is generated: it is counted from the stored progress and read from the curriculum.
 */
export async function getModuleDone(
  learner: Learner,
  lessonId: string,
  options: PracticeOptions = {},
): Promise<ModuleDone | null> {
  const curriculum = await loadCurriculum(options);
  const path = pathOfStep(curriculum, lessonId);
  const place = path ? placeOf(curriculum, path, lessonId) : null;
  if (!path || !place || place.position !== place.of) return null;
  const rows = await lessonProgressRepository.list(options.db ?? getDb(), learner.userId);
  const completed = new Set(rows.filter((row) => row.completedAt).map((row) => row.lessonId));
  const steps = moduleSteps(place.module);
  if (!steps.every((step) => completed.has(step.id))) return null;
  const map = pathMap(curriculum, path, completed);
  const mine = new Set(steps.map((step) => step.id));
  const lessons = place.module.lessons;
  const moduleRows = rows.filter((row) => mine.has(row.lessonId));
  const canDo = [...new Set(steps.flatMap((step) => step.objectives))].flatMap((id) => {
    const objective = curriculum.getObjective(id);
    return objective ? [objective.canDo] : [];
  });
  const nextModule = map.modules.find((entry) => entry.status !== "done");
  const nextFirst = nextModule?.steps[0]?.step;
  return {
    module: { id: place.module.id, title: place.module.title },
    steps: steps.map((step) => ({ id: step.id, project: isProject(step) })),
    lessons: lessons.length,
    exercises: lessons.reduce((sum, lesson) => sum + lesson.practice.length + lesson.check.length, 0),
    minutes: steps.reduce((sum, step) => sum + step.minutes, 0),
    helpsUsed: moduleRows.reduce(
      (sum, row) => sum + row.solutionShown.length + Object.values(row.hints).reduce((a, b) => a + b, 0),
      0,
    ),
    canDo,
    path,
    trail: map.modules.map((entry) => ({
      id: entry.module.id,
      title: entry.module.title,
      status: entry.status,
      fill: entry.status === "done" ? 100 : entry.status === "current" ? (entry.done / entry.steps.length) * 100 : 0,
    })),
    next:
      nextModule && nextFirst
        ? {
            id: nextModule.module.id,
            title: nextModule.module.title,
            lessons: nextModule.module.lessons.length,
            firstStep: nextFirst.id,
          }
        : null,
  };
}
