import { getDb, lessonProgressRepository, profileRepository, trackProgressRepository } from "@pylab/db";
import { type AiTrackState, aiTrackState } from "@pylab/progress-policy";
import { loadCurriculum } from "./content.ts";
import { aiExamPassed } from "./exam.ts";
import type { Learner } from "./learner.ts";
import type { PracticeOptions } from "./practice.ts";

/**
 * The "Python for AI" track for one learner (PRD Decisions 8, #13): what Percorso (N1, N2), Today (N3b-B) and the
 * opening screen (N4) show. The track has a progress of its own beside the Python ladder: its lessons are ordinary
 * lesson progress, and `track_progress` keeps its two moments (the opening screen seen, the track first opened).
 * `user_profiles.current_path` is never read or written here.
 */
export interface AiTrackOverview {
  /** Closed with what is missing, open with the map and the next step, or completed. */
  readonly state: AiTrackState;
  /** The opening screen (N4) was shown: the P3 exam's result does not send there again. */
  readonly introSeen: boolean;
  /** The learner has opened the track (a lesson of it) at least once. */
  readonly opened: boolean;
  /** When the learner last worked on an AI lesson (Today's card: "last time…"); null before the first. */
  readonly lastActivityAt: Date | null;
}

export async function getAiTrack(learner: Learner, options: PracticeOptions = {}): Promise<AiTrackOverview> {
  const db = options.db ?? getDb();
  const curriculum = await loadCurriculum({ ...options, db });
  const [profile, rows, moments, passed] = await Promise.all([
    profileRepository.get(db, learner.userId),
    lessonProgressRepository.list(db, learner.userId),
    trackProgressRepository.get(db, learner.userId, "ai"),
    aiExamPassed(learner, { ...options, db }),
  ]);
  const records = rows.map((row) => ({ lessonId: row.lessonId, step: row.step, completedAt: row.completedAt }));
  const aiRows = rows.filter((row) => curriculum.aiModuleOf(row.lessonId));
  const last = aiRows.reduce<Date | null>(
    (latest, row) => (!latest || row.updatedAt > latest ? row.updatedAt : latest),
    null,
  );
  return {
    // Completed once the AI exam (#20) is passed, with A1–A4 done.
    state: aiTrackState(curriculum, profile?.earnedBand ?? null, records, passed),
    introSeen: Boolean(moments?.introSeenAt),
    opened: Boolean(moments?.openedAt),
    lastActivityAt: last,
  };
}

/** The opening screen was shown (N4): stored once, so the exam result's button sends there only the first time. */
export async function markAiIntroSeen(learner: Learner, options: PracticeOptions = {}): Promise<void> {
  const db = options.db ?? getDb();
  await trackProgressRepository.markIntroSeen(db, learner.userId, "ai", options.now);
}
