import type { Band, LearningPath } from "@pylab/contracts";
import { getDb, lessonProgressRepository, profileRepository } from "@pylab/db";
import { PATHS, pathHasContent } from "@pylab/paths";
import { loadCurriculum } from "./content.ts";
import type { Learner } from "./learner.ts";
import { PracticeError, type PracticeOptions } from "./practice.ts";

/**
 * The Path page (US-7, boards D1 and D2): the path in use with every step the learner finished, and the change of
 * path, which the authority table puts under "ask first" (the dialog D2 is that question). Changing path only moves
 * `user_profiles.current_path`: lesson progress is kept, so going back finds every lesson as it was left.
 */

export type PathOverview = {
  /** No path yet: the empty state (D1-empty), before the placement test or "Start from P1". */
  readonly path: LearningPath | null;
  /** The steps finished, on any path. */
  readonly completed: readonly string[];
  /** The band earned by exam, if any (the header and the exam card read it). */
  readonly earnedBand: Band | null;
};

export async function getPathOverview(learner: Learner, options: PracticeOptions = {}): Promise<PathOverview> {
  const db = options.db ?? getDb();
  const [profile, rows] = await Promise.all([
    profileRepository.get(db, learner.userId),
    lessonProgressRepository.list(db, learner.userId),
  ]);
  return {
    path: profile?.currentPath ?? null,
    completed: rows.filter((row) => row.completedAt).map((row) => row.lessonId),
    earnedBand: profile?.earnedBand ?? null,
  };
}

/** The paths D2 offers, in scale order, and whether each has its lessons written yet (only those can be chosen). */
export async function pathChoices(
  options: PracticeOptions = {},
): Promise<readonly { readonly path: LearningPath; readonly ready: boolean }[]> {
  const curriculum = await loadCurriculum(options);
  return PATHS.map((path) => ({ path, ready: pathHasContent(curriculum, path) }));
}

/**
 * "Confirm" on D2: the chosen path becomes the learner's. The learner asked for it on the dialog; a path whose lessons
 * are not written yet is refused. Nothing else changes: finished lessons, review cards and exam attempts stay.
 */
export async function changePath(
  learner: Learner,
  path: LearningPath,
  options: PracticeOptions = {},
): Promise<LearningPath> {
  if (!PATHS.includes(path)) throw new PracticeError("bad_request", `no path ${path}`);
  if (!pathHasContent(await loadCurriculum(options), path))
    throw new PracticeError("not_reachable", `path ${path} has no lessons yet`);
  const db = options.db ?? getDb();
  return (await profileRepository.upsert(db, learner.userId, { currentPath: path })).currentPath ?? path;
}
