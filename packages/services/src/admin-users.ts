import type { Band, LearningPath } from "@pylab/contracts";
import type { Localized } from "@pylab/curriculum";
import {
  ADMIN_USER_FILTERS,
  type AdminUserFilter,
  type AdminUserRow,
  adminUsersRepository,
  type Db,
  getDb,
  lessonProgressRepository,
  practiceHistoryRepository,
  profileRepository,
} from "@pylab/db";
import { nextStep } from "@pylab/progress-policy";
import { type ContentOptions, loadCurriculum } from "./content.ts";
import { type AdminActor, assertCan } from "./invites.ts";

/**
 * The admin's people pages (US-3, boards J4 and J5): who has an account, their role and state, and where they are on
 * their path. Reading is permission user:get (list: user:list); changing a role, suspending and closing sessions go
 * through Better Auth's admin plugin (packages/auth), which checks the permission and records each change.
 *
 * What a learner did is shown as counts and places only: never their code, their exam answers or what they wrote to
 * the tutor. Their rows are read with the repositories that open the learner's own scope (`withUser`), so row-level
 * security is the same as when the learner reads them.
 */

export { ADMIN_USER_FILTERS, type AdminUserFilter };

/** Where a learner is (J4 "Where", J5 "Path"): a lesson of a module, the path's exam, or nowhere yet. */
export type AdminUserPlace =
  | {
      readonly kind: "lesson";
      readonly band: Band;
      readonly module: Localized;
      /** 1-based, lessons then the project. */
      readonly position: number;
      readonly of: number;
    }
  | { readonly kind: "exam"; readonly path: LearningPath }
  | null;

export type AdminUserListRow = AdminUserRow & { readonly place: AdminUserPlace };

/** Everything the user page (J5) shows about one person. */
export type AdminUserDetail = AdminUserRow & {
  /** Suspended now (a ban with an end that has passed is not one). */
  readonly suspended: boolean;
  readonly passkeys: { readonly count: number; readonly names: readonly string[] };
  readonly openSessions: number;
  readonly path: {
    /** The level estimated by the placement test or the exams, if any. */
    readonly band: Band | null;
    readonly place: AdminUserPlace;
    /** Practice items solved, each once. */
    readonly solved: number;
    readonly lastPracticeAt: Date | null;
  };
};

/** Suspended now: banned, with no end or an end still ahead. */
export const isSuspended = (row: Pick<AdminUserRow, "banned" | "banExpires">, now: Date = new Date()): boolean =>
  row.banned && (!row.banExpires || row.banExpires > now);

async function placeOf(db: Db, userId: string, options: ContentOptions): Promise<AdminUserPlace> {
  const [profile, rows] = await Promise.all([
    profileRepository.get(db, userId),
    lessonProgressRepository.list(db, userId),
  ]);
  const path = profile?.currentPath ?? null;
  if (!path) return null;
  const curriculum = await loadCurriculum({ ...options, db });
  const next = nextStep(
    curriculum,
    path,
    rows.map((row) => ({ lessonId: row.lessonId, step: row.step, completedAt: row.completedAt })),
  );
  if (next.kind === "exam") return { kind: "exam", path };
  if (next.kind !== "lesson") return null;
  const { module, position, of } = next.place;
  return { kind: "lesson", band: module.band, module: module.title, position, of };
}

/**
 * The people with an account for the Users page (J4), newest first; `search` matches email or name, `filter` keeps the
 * admins, the authors or the suspended. Each row says where the person is on their path. Permission user:list.
 */
export async function listUsers(
  actor: AdminActor,
  { search = "", filter = "all" }: { search?: string; filter?: AdminUserFilter } = {},
  db: Db = getDb(),
  options: Omit<ContentOptions, "db"> = {},
): Promise<{ rows: AdminUserListRow[]; total: number }> {
  assertCan(actor, { user: ["list"] });
  const { rows, total } = await adminUsersRepository.list(db, { search, filter, limit: 200 });
  const places = await Promise.all(rows.map((row) => placeOf(db, row.id, options)));
  return { rows: rows.map((row, i) => ({ ...row, place: places[i] ?? null })), total };
}

/**
 * One person for the user page (J5): profile and sign-in (passkeys by name, sessions open), their level, where they
 * are, practice items solved and their last practice. Null for an unknown id. Permission user:get.
 */
export async function getAdminUser(
  actor: AdminActor,
  userId: string,
  db: Db = getDb(),
  options: Omit<ContentOptions, "db"> & { now?: Date } = {},
): Promise<AdminUserDetail | null> {
  assertCan(actor, { user: ["get"] });
  if (typeof userId !== "string" || !userId || userId.length > 200) return null;
  const row = await adminUsersRepository.get(db, userId);
  if (!row) return null;
  const now = options.now ?? new Date();
  const [access, profile, place, practice] = await Promise.all([
    adminUsersRepository.access(db, userId, now),
    profileRepository.get(db, userId),
    placeOf(db, userId, options),
    practiceHistoryRepository.summary(db, userId),
  ]);
  return {
    ...row,
    suspended: isSuspended(row, now),
    passkeys: access.passkeys,
    openSessions: access.openSessions,
    path: {
      band: profile?.overallBand ?? profile?.earnedBand ?? null,
      place,
      solved: practice.solved,
      lastPracticeAt: practice.lastAt,
    },
  };
}
