import type { BudgetConfig } from "@pylab/agent-kit";
import { roleCan } from "@pylab/auth/access";
import type { Curriculum } from "@pylab/curriculum";
import { adminUsersRepository, aiUsageRepository, contentCheckRepository, type Db } from "@pylab/db";
import { aiSpendDashboard, NotAdminError } from "./ai-spend.ts";
import { loadCurriculum } from "./content.ts";
import { listInvites } from "./invites.ts";
import { type AdminMetrics, adminMetrics, metricsMonths } from "./metrics.ts";

/** The ranges of the Overview's filter: the last 7 days, the last 30 days, everything shown. */
export const OVERVIEW_RANGES = ["7d", "30d", "all"] as const;
export type OverviewRange = (typeof OVERVIEW_RANGES)[number];

export const OVERVIEW_EXPIRING_DAYS = 3;
export const OVERVIEW_SUSPENDED_DAYS = 14;
const DAY_MS = 86_400_000;
/** Weeks and registration months each range shows. */
const WEEKS: Record<OverviewRange, number> = { "7d": 2, "30d": 5, all: 13 };
const MONTHS: Record<OverviewRange, number> = { "7d": 1, "30d": 2, all: 6 };

export type OverviewTodo = {
  /** Open invites that run out within 3 days. */
  expiringInvites: number;
  /** People suspended for more than 2 weeks. */
  longSuspended: number;
  /** Exercises that fail their content checks in the latest full run; null while no full run was kept. */
  failingItems: number | null;
};

export type OverviewCostWeek = { week: string; usd: number; activeUsers: number; perActiveUserUsd: number | null };

export type AdminOverview = {
  range: OverviewRange;
  todo: OverviewTodo;
  /** The Measures page's numbers, as that page shows them (same service). */
  metrics: AdminMetrics;
  /** AI cost per active user by week, oldest first, against the weekly share of the monthly target. */
  costWeeks: OverviewCostWeek[];
  weeklyTargetUsd: number | null;
  /** The latest full run of the content checks: when, on which release, and whether a publish came after it. */
  checks: { at: Date; stale: boolean } | null;
  /** Exercises per band. Counts only. `inReview` and `failing` are null while that data does not exist. */
  itemsByBand: { band: string; published: number; inReview: number | null; failing: number | null }[];
};

const sumWindow = (cohorts: AdminMetrics["cohorts"], key: "d7" | "d30") => ({
  eligible: cohorts.reduce((t, c) => t + c[key].eligible, 0),
  met: cohorts.reduce((t, c) => t + c[key].met, 0),
});

/**
 * The Overview (J1): what needs attention and how the beta is going, in counts and percentages only: no name, email or
 * id comes out and the admins are left out of every count. It reuses the Measures and AI spend services, so its numbers
 * are theirs. Admins only (permission metrics:read).
 */
export async function adminOverview(
  actor: { role: string | null; userId: string },
  deps: {
    db: Db;
    budget: BudgetConfig;
    adminEmails: readonly string[];
    range?: OverviewRange;
    now?: Date;
    curriculum?: Curriculum;
  },
): Promise<AdminOverview> {
  if (!roleCan(actor.role, { metrics: ["read"] })) throw new NotAdminError("only admins can see the overview");
  const now = deps.now ?? new Date();
  const range = deps.range ?? "30d";
  const { db } = deps;
  const [metrics, spend, weeks, invites, longSuspended, curriculum, fullRun, lastRun] = await Promise.all([
    adminMetrics(actor, { db, budget: deps.budget, adminEmails: deps.adminEmails, now }),
    aiSpendDashboard(actor, { db, budget: deps.budget, now }),
    aiUsageRepository.weeklyTotals(db, { weeks: WEEKS[range], at: now }),
    // Expired or not at the overview's own time (the page's `now`), like every other number on it.
    listInvites({ userId: actor.userId, role: actor.role }, db, now),
    adminUsersRepository.suspendedBefore(db, new Date(now.getTime() - OVERVIEW_SUSPENDED_DAYS * DAY_MS), now),
    loadCurriculum({ curriculum: deps.curriculum }),
    contentCheckRepository.latestFull(db),
    contentCheckRepository.latest(db),
  ]);
  const limit = now.getTime() + OVERVIEW_EXPIRING_DAYS * DAY_MS;
  const expiringInvites = invites.filter((i) => i.status === "active" && i.expiresAt.getTime() <= limit).length;

  const bands = new Map<string, number>();
  const bandOf = new Map<string, string>();
  for (const item of curriculum.items) {
    bands.set(item.band, (bands.get(item.band) ?? 0) + 1);
    bandOf.set(item.id, item.band);
  }
  // Problems are named `ex-p1-03` or `ex-p1-03 starter`: the first word is the item. Lessons and exams are not here.
  const failing = new Map<string, number>();
  const failingIds = new Set<string>();
  for (const problem of fullRun?.problems ?? []) {
    const id = problem.id.split(" ")[0] as string;
    const band = bandOf.get(id);
    if (band && !failingIds.has(id)) {
      failingIds.add(id);
      failing.set(band, (failing.get(band) ?? 0) + 1);
    }
  }

  const keep = new Set(metricsMonths(now, MONTHS[range]));
  const cohorts = metrics.cohorts.filter((c) => keep.has(c.month));
  return {
    range,
    todo: { expiringInvites, longSuspended, failingItems: fullRun ? failingIds.size : null },
    checks: fullRun ? { at: fullRun.ranAt, stale: !!lastRun && lastRun.ranAt > fullRun.ranAt } : null,
    // D7 and D30 are summed over the months shown, so the figures agree with the bars (Tutto is the Measures page's).
    metrics: {
      ...metrics,
      cohorts,
      d7: sumWindow(cohorts, "d7"),
      d30: sumWindow(cohorts, "d30"),
    },
    costWeeks: weeks.map((w) => ({
      week: w.week,
      usd: w.usd,
      activeUsers: w.users,
      perActiveUserUsd: w.users > 0 ? w.usd / w.users : null,
    })),
    weeklyTargetUsd: spend.thresholdUsd > 0 ? (spend.thresholdUsd * 12) / 52 : null,
    itemsByBand: [...bands]
      .map(([band, published]) => ({
        band,
        published,
        inReview: null,
        failing: fullRun ? (failing.get(band) ?? 0) : null,
      }))
      .sort((a, b) => a.band.localeCompare(b.band)),
  };
}
