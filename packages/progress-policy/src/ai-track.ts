import { AI_TRACK_BRANCHES_FROM, type Band, bandSchema } from "@pylab/contracts";
import {
  type AiStepPlace,
  type AiTrackCurriculum,
  type AiTrackMap,
  aiTrackMap,
  lessonPages,
  type PathCurriculum,
  pathForBand,
  pathMap,
} from "@pylab/paths";
import type { LessonRecord } from "./index.ts";

/**
 * The "Python for AI" track's rules (PRD Decisions 8, #13): when it opens and what comes next on it. Pure: the
 * services hand in the profile's earned band and the lesson progress.
 */

const rank = (band: Band | null | undefined) => (band ? bandSchema.options.indexOf(band) : -1);

/**
 * Rule 6, the AI track opens after the P3 exam: the band earned by exam is above P3 (the P3 exam earns P4). A higher
 * exam passed counts too (P4 or P5 earned). A band only estimated by the placement test never opens it, and neither
 * does a partial promotion, which earns no band: both leave `earnedBand` below P4.
 */
export function canOpenAiTrack(earnedBand: Band | null | undefined): boolean {
  return rank(earnedBand) > rank(AI_TRACK_BRANCHES_FROM);
}

/** What is still missing before the track opens (the "Per aprirlo" box of board N1). */
export interface AiTrackMissing {
  /** The modules of the band the track branches from (P3) finished, out of its modules. */
  readonly modules: { readonly done: number; readonly total: number };
  /** The band's exam still has to be passed (always, while the track is closed). */
  readonly exam: true;
}

/** The next step on the AI track, as `nextStep` gives it on the Python line. */
export type AiNextStep =
  | {
      readonly kind: "lesson";
      readonly place: AiStepPlace;
      /** The page to resume at: 0 for a lesson never opened. */
      readonly resumeStep: number;
      readonly started: boolean;
    }
  /** Every required module is done (and the optional one too, or it is not out): the AI exam is next. */
  | { readonly kind: "exam" }
  /** The next module is still in preparation: nothing to do on the track until its lessons are out. */
  | { readonly kind: "waiting" };

export type AiTrackState =
  | { readonly kind: "closed"; readonly missing: AiTrackMissing }
  | { readonly kind: "open"; readonly map: AiTrackMap; readonly next: AiNextStep }
  /** Every module done and the AI exam passed. */
  | { readonly kind: "completed"; readonly map: AiTrackMap };

/** Rule 6, the next AI step: linear like the Python line; the exam once A1–A4 are done, even if A5 is left. */
export function aiNextStep(curriculum: AiTrackCurriculum, lessons: readonly LessonRecord[]): AiNextStep {
  const completed = new Set(lessons.filter((lesson) => lesson.completedAt).map((lesson) => lesson.lessonId));
  const map = aiTrackMap(curriculum, completed);
  const place = map.current;
  // A5 is optional: once A1–A4 are done the exam is the next step, and A5 stays open on Percorso.
  if (map.examOpen && (!place || place.module.optional)) return { kind: "exam" };
  if (!place) return { kind: "waiting" };
  const record = lessons.find((lesson) => lesson.lessonId === place.step.id);
  return {
    kind: "lesson",
    place,
    resumeStep: Math.min(record?.step ?? 0, lessonPages(place.step).length - 1),
    started: record !== undefined,
  };
}

/**
 * Where the learner stands on the AI track, for Percorso, Today and the opening screen. Closed: what is missing (the
 * modules of P3 left and its exam). Open: the map and the next step. `aiExamPassed` comes from the AI exam (#20);
 * until it exists the track is never completed.
 */
export function aiTrackState(
  curriculum: AiTrackCurriculum & PathCurriculum,
  earnedBand: Band | null | undefined,
  lessons: readonly LessonRecord[],
  aiExamPassed = false,
): AiTrackState {
  const completed = new Set(lessons.filter((lesson) => lesson.completedAt).map((lesson) => lesson.lessonId));
  if (!canOpenAiTrack(earnedBand)) {
    const band = pathMap(curriculum, pathForBand(AI_TRACK_BRANCHES_FROM), completed);
    const done = band.modules.filter((entry) => entry.status === "done").length;
    return { kind: "closed", missing: { modules: { done, total: band.modules.length }, exam: true } };
  }
  const map = aiTrackMap(curriculum, completed);
  if (aiExamPassed && map.examOpen) return { kind: "completed", map };
  return { kind: "open", map, next: aiNextStep(curriculum, lessons) };
}
