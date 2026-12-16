import { type BudgetConfig, monthKey } from "@pylab/agent-kit";
import { isRootAdminEmail, roleCan } from "@pylab/auth/access";
import {
  type Db,
  type MetricsAccount,
  type MetricsFacts,
  type MetricsInvite,
  metricsRepository,
  normalizeEmail,
} from "@pylab/db";
import { dayOf } from "@pylab/progress-policy";
import { aiSpendDashboard, NotAdminError } from "./ai-spend.ts";
import { DEFAULT_TIME_ZONE } from "./practice.ts";

/**
 * The success measures of the PRD (§Measurement, PROJECT.md), read from the tables the app already keeps: no
 * external provider and nothing per person. Activation is the first session after the placement test; D7 and D30 are
 * the shares of the activated with 3 sessions in their first 7 days and 10 in their first 30.
 */
export const METRIC_TARGETS = {
  /** A new person finishes the placement test and the first session within this many minutes of registering. */
  firstSessionMinutes: 30,
  d7: { days: 7, sessions: 3, share: 0.4 },
  d30: { days: 30, sessions: 10, share: 0.2 },
} as const;

/** How many registration months the funnel shows, the current one included. */
export const METRICS_MONTHS = 6;

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** Learners read at the same time: the database pool holds a handful of connections. */
const BATCH = 5;

/** The activated people whose window has closed (`eligible`) and, of those, how many reached the number of sessions. */
export type RetentionCount = { eligible: number; met: number };

/** One registration month. Counts only. */
export type MetricsCohort = {
  /** `2026-12`: the UTC calendar month. */
  month: string;
  /** Invites made in the month (the admins' own addresses left out). */
  invited: number;
  registered: number;
  /** Finished the placement test. */
  placementDone: number;
  /** Finished a session after the placement test. */
  activated: number;
  d7: RetentionCount;
  d30: RetentionCount;
};

export type AdminMetrics = {
  /** The current UTC month. */
  month: string;
  /** The zone the days of a session are counted in. */
  timeZone: string;
  /** No one but the admins has signed up or been invited in the months shown. */
  empty: boolean;
  /** Newest month first; months with neither an invite nor a registration are left out, the current one stays. */
  cohorts: MetricsCohort[];
  /** All the months shown together. */
  d7: RetentionCount;
  d30: RetentionCount;
  /** Registration to the first session, over the people activated in the months shown. */
  firstSession: { activated: number; medianMinutes: number | null; withinTarget: number };
  /** The exams finished this month, by band. */
  exams: { band: string; attempts: number; passed: number }[];
  /** The AI cost per active user this month against the target (the AI spend page's figure); null when not readable. */
  cost: { perActiveUserUsd: number | null; activeUsers: number; thresholdUsd: number; overThreshold: boolean } | null;
};

/** What one learner contributes: derived from their facts, never kept. Exported for the tests. */
export type LearnerOutcome = {
  placementDone: boolean;
  activated: boolean;
  /** Minutes from registering to the first session after the placement test; null until activated. */
  minutesToFirstSession: number | null;
  /** Null while the window is still open (or the person is not activated): not counted either way. */
  d7: boolean | null;
  d30: boolean | null;
};

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

/**
 * Where one learner stands. A session is a day with practice, counted as the milestones count it (a graded attempt or a
 * lesson finished; placement and exam answers are not practice). The window starts on the day of the first session
 * after the placement test, that day included: 3 sessions within its first 7 days (the 7th day counts, the 8th does
 * not). Someone who retook the placement test counts from the first one they finished.
 */
export function learnerOutcome(
  account: Pick<MetricsAccount, "createdAt">,
  facts: Pick<MetricsFacts, "placementFinishedAt" | "practiceAt">,
  now: Date,
  timeZone: string,
): LearnerOutcome {
  const placement = facts.placementFinishedAt;
  if (!placement) return { placementDone: false, activated: false, minutesToFirstSession: null, d7: null, d30: null };
  const after = facts.practiceAt.filter((at) => at.getTime() >= placement.getTime() && at.getTime() <= now.getTime());
  const first = after[0];
  if (!first) return { placementDone: true, activated: false, minutesToFirstSession: null, d7: null, d30: null };
  const start = dayNumber(dayOf(first, timeZone));
  const sessionDays = new Set(after.map((at) => dayNumber(dayOf(at, timeZone))));
  const within = (days: number) => [...sessionDays].filter((day) => day - start < days).length;
  const elapsed = dayNumber(dayOf(now, timeZone)) - start;
  const reached = (target: { days: number; sessions: number }) =>
    elapsed >= target.days ? within(target.days) >= target.sessions : null;
  return {
    placementDone: true,
    activated: true,
    minutesToFirstSession: Math.max(0, (first.getTime() - account.createdAt.getTime()) / MINUTE_MS),
    d7: reached(METRIC_TARGETS.d7),
    d30: reached(METRIC_TARGETS.d30),
  };
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

const isAdminRole = (role: string | null) =>
  (role ?? "")
    .split(",")
    .map((name) => name.trim())
    .includes("admin");

const monthStart = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1));

/** The UTC months shown, oldest first, the one of `now` last. */
export function metricsMonths(now: Date, count = METRICS_MONTHS): string[] {
  return Array.from({ length: count }, (_, i) =>
    monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - i), 15))),
  );
}

export type MetricsInput = {
  accounts: readonly MetricsAccount[];
  invites: readonly MetricsInvite[];
  /** The facts of every learner, by account id; a learner without an entry counts as someone who did nothing yet. */
  facts: ReadonlyMap<string, MetricsFacts>;
  adminEmails: readonly string[];
  now: Date;
  timeZone: string;
};

const NO_FACTS: MetricsFacts = { placementFinishedAt: null, practiceAt: [], exams: [] };

/** The accounts that count: everyone but the admins (the role, or an address in ADMIN_EMAILS). */
export function learnersOf(accounts: readonly MetricsAccount[], adminEmails: readonly string[]): MetricsAccount[] {
  return accounts.filter((account) => !isAdminRole(account.role) && !isRootAdminEmail(account.email, adminEmails));
}

/** Sums the facts into the page's figures. Pure: the service reads, this counts. */
export function summarizeMetrics(input: MetricsInput): Omit<AdminMetrics, "cost"> {
  const { now, timeZone } = input;
  const months = metricsMonths(now);
  const current = months[months.length - 1] as string;
  const learners = learnersOf(input.accounts, input.adminEmails);
  const adminAddresses = new Set(input.accounts.filter((a) => isAdminRole(a.role)).map((a) => normalizeEmail(a.email)));
  const isAdminAddress = (email: string | null) =>
    email !== null && (adminAddresses.has(normalizeEmail(email)) || isRootAdminEmail(email, input.adminEmails));

  const cohorts = new Map<string, MetricsCohort>(
    months.map((month) => [
      month,
      {
        month,
        invited: 0,
        registered: 0,
        placementDone: 0,
        activated: 0,
        d7: { eligible: 0, met: 0 },
        d30: { eligible: 0, met: 0 },
      },
    ]),
  );
  for (const invite of input.invites) {
    const cohort = cohorts.get(monthKey(invite.createdAt));
    if (cohort && !isAdminAddress(invite.usedByEmail)) cohort.invited += 1;
  }
  const minutes: number[] = [];
  for (const learner of learners) {
    const cohort = cohorts.get(monthKey(learner.createdAt));
    if (!cohort) continue;
    cohort.registered += 1;
    const outcome = learnerOutcome(learner, input.facts.get(learner.id) ?? NO_FACTS, now, timeZone);
    if (outcome.placementDone) cohort.placementDone += 1;
    if (!outcome.activated) continue;
    cohort.activated += 1;
    if (outcome.minutesToFirstSession !== null) minutes.push(outcome.minutesToFirstSession);
    for (const [key, met] of [
      ["d7", outcome.d7],
      ["d30", outcome.d30],
    ] as const) {
      if (met === null) continue;
      cohort[key].eligible += 1;
      if (met) cohort[key].met += 1;
    }
  }

  const shown = [...cohorts.values()].reverse();
  const sum = (key: "d7" | "d30"): RetentionCount => ({
    eligible: shown.reduce((total, c) => total + c[key].eligible, 0),
    met: shown.reduce((total, c) => total + c[key].met, 0),
  });

  const byBand = new Map<string, { attempts: number; passed: number }>();
  for (const learner of learners) {
    for (const exam of (input.facts.get(learner.id) ?? NO_FACTS).exams) {
      if (monthKey(exam.finishedAt) !== current) continue;
      const row = byBand.get(exam.band) ?? { attempts: 0, passed: 0 };
      row.attempts += 1;
      if (exam.promoted) row.passed += 1;
      byBand.set(exam.band, row);
    }
  }

  const kept = shown.filter((c) => c.month === current || c.invited > 0 || c.registered > 0);
  return {
    month: current,
    timeZone,
    empty: shown.every((c) => c.invited === 0 && c.registered === 0),
    cohorts: kept,
    d7: sum("d7"),
    d30: sum("d30"),
    firstSession: {
      activated: minutes.length,
      medianMinutes: median(minutes),
      withinTarget: minutes.filter((m) => m <= METRIC_TARGETS.firstSessionMinutes).length,
    },
    exams: [...byBand].map(([band, row]) => ({ band, ...row })).sort((a, b) => a.band.localeCompare(b.band)),
  };
}

/**
 * The Measures page (I5): the funnel by registration month, D7 and D30, the time to the first session, the exams of the
 * month and the AI cost per active user. Counts and percentages only, no name, email or id comes out; the admins are
 * left out of every count. Admins only (permission metrics:read).
 */
export async function adminMetrics(
  actor: { role: string | null },
  deps: { db: Db; budget: BudgetConfig; adminEmails: readonly string[]; now?: Date; timeZone?: string },
): Promise<AdminMetrics> {
  if (!roleCan(actor.role, { metrics: ["read"] })) throw new NotAdminError("only admins can see the measures");
  const now = deps.now ?? new Date();
  const timeZone = deps.timeZone ?? DEFAULT_TIME_ZONE;
  const months = metricsMonths(now);
  const since = monthStart(months[0] as string);
  const current = months[months.length - 1] as string;
  const [accounts, invites] = await Promise.all([
    metricsRepository.accounts(deps.db),
    metricsRepository.invitesSince(deps.db, since),
  ]);
  // One learner at a time in their own context (row-level security stays on), a few at once. Whoever registered
  // before the months shown only adds this month's exams, so their history is never read.
  const learners = learnersOf(accounts, deps.adminEmails);
  const facts = new Map<string, MetricsFacts>();
  for (let i = 0; i < learners.length; i += BATCH) {
    await Promise.all(
      learners.slice(i, i + BATCH).map(async (learner) => {
        facts.set(
          learner.id,
          await metricsRepository.facts(deps.db, learner.id, {
            examsSince: monthStart(current),
            examsOnly: learner.createdAt.getTime() < since.getTime(),
          }),
        );
      }),
    );
  }
  const summary = summarizeMetrics({ accounts, invites, facts, adminEmails: deps.adminEmails, now, timeZone });
  let cost: AdminMetrics["cost"] = null;
  try {
    const spend = await aiSpendDashboard(actor, { db: deps.db, budget: deps.budget, now });
    cost = {
      perActiveUserUsd: spend.perActiveUserUsd,
      activeUsers: spend.activeUsers,
      thresholdUsd: spend.thresholdUsd,
      overThreshold: spend.overThreshold,
    };
  } catch (error) {
    if (!(error instanceof NotAdminError)) throw error;
  }
  return { ...summary, cost };
}
