import type { Band, Skill } from "@pylab/contracts";
import { EXAM_SKILLS, type ExamRules, examRules } from "./rules.ts";

const DAY_MS = 86_400_000;

/** An earlier attempt at the same band's exam, as the rules need it. */
export type PastAttempt = {
  readonly finishedAt: Date;
  /** The exam version it took (1-based). */
  readonly version: number;
  /** The skills it passed itself (the verdict's `passedNow`), never the ones it carried. */
  readonly passedNow: readonly Skill[];
};

/**
 * Partial promotion: the skills passed in earlier attempts that still hold at `now`, each for `partialValidDays`
 * from the attempt that passed it (carrying a skill forward does not renew it).
 */
export function carriedSkills(
  band: Band,
  attempts: readonly PastAttempt[],
  now: Date,
  rules: ExamRules = examRules(band),
): Skill[] {
  const validFor = rules.partialValidDays * DAY_MS;
  const held = new Set<Skill>();
  for (const attempt of attempts) {
    if (now.getTime() - attempt.finishedAt.getTime() > validFor) continue;
    for (const skill of attempt.passedNow) held.add(skill);
  }
  return EXAM_SKILLS.filter((skill) => held.has(skill));
}

/** The skills a new attempt asks: those not carried. */
export function skillsToRepeat(carried: readonly Skill[]): Skill[] {
  const held = new Set(carried);
  return EXAM_SKILLS.filter((skill) => !held.has(skill));
}

export type RetakeStatus =
  | { readonly open: true }
  | {
      readonly open: false;
      /** When the days part is met (the sessions may still be missing). */
      readonly opensOn: Date;
      readonly sessionsMissing: number;
    };

/**
 * Whether a new attempt is open after a failed one: at least `retakeAfterDays` days and `retakeAfterSessions`
 * practice sessions on the missed objectives since it finished. No earlier attempt: open.
 */
export function retakeStatus(
  band: Band,
  last: { readonly finishedAt: Date; readonly sessionsSince: number } | null,
  now: Date,
  rules: ExamRules = examRules(band),
): RetakeStatus {
  if (!last) return { open: true };
  const opensOn = new Date(last.finishedAt.getTime() + rules.retakeAfterDays * DAY_MS);
  const sessionsMissing = Math.max(0, rules.retakeAfterSessions - Math.max(0, last.sessionsSince));
  if (now.getTime() >= opensOn.getTime() && sessionsMissing === 0) return { open: true };
  return { open: false, opensOn, sessionsMissing };
}

/**
 * The version of the exam a new attempt takes (1-based): one not seen yet, picked by the seed among those left; when
 * every version has been seen, the one seen longest ago. `seen` is in the order the attempts were taken.
 */
export function pickVersion(
  band: Band,
  seen: readonly number[],
  seed: number,
  rules: ExamRules = examRules(band),
): number {
  if (!Number.isFinite(seed)) throw new Error("pickVersion: the seed is not a finite number");
  const all = Array.from({ length: rules.versions }, (_, index) => index + 1);
  const unknown = seen.find((version) => !all.includes(version));
  if (unknown !== undefined) throw new Error(`pickVersion: version ${unknown} is not one of 1..${rules.versions}`);
  const unseen = all.filter((version) => !seen.includes(version));
  if (unseen.length > 0) {
    const index = Math.abs(Math.trunc(seed)) % unseen.length;
    return unseen[index] as number;
  }
  // Every version seen: the one whose last sitting is the oldest.
  const lastSeen = (version: number) => seen.lastIndexOf(version);
  return all.reduce((oldest, version) => (lastSeen(version) < lastSeen(oldest) ? version : oldest));
}
