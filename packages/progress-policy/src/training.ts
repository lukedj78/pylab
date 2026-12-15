import type { LearningPath, Skill } from "@pylab/contracts";
import { isProject, type PathCurriculum, type PathStep, pathSteps } from "@pylab/paths";

/**
 * Rule 5, the path after an exam not passed (US-15, board E4): the "can do" objectives the attempt missed, and the
 * practice sessions added to the path on them before a new attempt opens. Planning the next session is an action the
 * progress agent takes on its own with rules in code, no model (PRD, authority table). Pure: the services hand in the
 * attempt's answers and the practice days since it.
 */

/** One answer of the attempt, as the rule needs it: the item's objective, its skill and whether it was right. */
export interface ExamAnswerRecord {
  readonly objective: string;
  readonly skill: Skill;
  readonly correct: boolean;
}

/**
 * The objectives to train: those of the wrong answers in the skills not passed, in the order the exam asked them,
 * each once. A skill passed (or carried) adds nothing, even where an answer in it was wrong.
 */
export function missedObjectives(answers: readonly ExamAnswerRecord[], failed: readonly Skill[]): string[] {
  const failedSkills = new Set(failed);
  const missed: string[] = [];
  for (const answer of answers) {
    if (answer.correct || !failedSkills.has(answer.skill) || missed.includes(answer.objective)) continue;
    missed.push(answer.objective);
  }
  return missed;
}

export interface TrainingSession {
  /** 1-based. */
  readonly number: number;
  readonly objective: string;
  /** The lesson of the path that teaches the objective (its mini-project when no lesson does). */
  readonly step: PathStep;
  readonly done: boolean;
}

/**
 * The sessions added to the path: `count` of them (the exam rules' sessions before a new attempt), taking the missed
 * objectives in turn and, for each, the lessons of the path that teach it in path order, again from the first once
 * they run out. A session is done once the learner has practised that many days on the missed objectives
 * (`sessionsDone`), so the first ones are done first. Empty when nothing was missed or the path teaches none of it.
 */
export function trainingPlan(
  curriculum: PathCurriculum,
  path: LearningPath,
  missed: readonly string[],
  count: number,
  sessionsDone: number,
): TrainingSession[] {
  const steps = pathSteps(curriculum, path);
  const teaching = missed
    .map((objective) => {
      const on = steps.filter((step) => step.objectives.includes(objective));
      const lessons = on.filter((step) => !isProject(step));
      return { objective, steps: lessons.length > 0 ? lessons : on };
    })
    .filter((entry) => entry.steps.length > 0);
  if (teaching.length === 0) return [];
  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const entry = teaching[index % teaching.length] as (typeof teaching)[number];
    const round = Math.floor(index / teaching.length);
    return {
      number: index + 1,
      objective: entry.objective,
      step: entry.steps[round % entry.steps.length] as PathStep,
      done: index < sessionsDone,
    };
  });
}
