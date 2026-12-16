import { readBudgetConfig } from "@pylab/agent-kit";
import { readAdminEnv } from "@pylab/config";
import { getDb } from "@pylab/db";
import { adminOverview, METRIC_TARGETS, OVERVIEW_RANGES, type OverviewRange } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { requirePermission } from "@/lib/access";
import { cn } from "@/lib/cn";
import { AdminTitle } from "../_components/admin-skeleton";
import { type Bar, Bars } from "./_components/bars";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ range?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminOverview" });
  return { title: t("title") };
}

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";
const figure = "m-0 text-heading-sm font-bold text-foreground";
const sub = "m-0 text-sm text-muted-foreground";
const isRange = (value: unknown): value is OverviewRange => OVERVIEW_RANGES.includes(value as OverviewRange);

/**
 * J1, Overview: what needs attention and how the beta is going at a glance. The to-do, four figures (the Measures and
 * AI spend numbers, from the same services) and four charts, each with a title and a sentence that sums it up. Counts and
 * percentages only: no name, email or id, the admins left out. Permission metrics:read.
 */
export default async function AdminOverviewPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { metrics: ["read"] }, "/app/admin/overview");
  const { range: rawRange } = await searchParams;
  const range: OverviewRange = isRange(rawRange) ? rawRange : "30d";
  const t = await getTranslations("AdminOverview");
  const overview = await adminOverview(
    { role: actor.role, userId: actor.userId },
    { db: getDb(), budget: readBudgetConfig(), adminEmails: readAdminEnv().ADMIN_EMAILS, range },
  );
  const { metrics, todo, costWeeks, weeklyTargetUsd, itemsByBand, checks } = overview;

  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const minutes = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "minute",
    unitDisplay: "short",
    maximumFractionDigits: 0,
  });
  const money = (usd: number) =>
    new Intl.NumberFormat(locale, { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(usd);
  const monthLabel = (month: string) =>
    new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${month}-01T00:00:00Z`),
    );
  const weekLabel = (week: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(
      new Date(`${week}T00:00:00Z`),
    );
  const checkDate = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: metrics.timeZone,
  });
  const share = (met: number, of: number) => (of > 0 ? met / of : null);

  const todos = [
    todo.expiringInvites > 0 && {
      key: "invites",
      href: "/app/admin/invites",
      text: t("todo.invites", { count: todo.expiringInvites }),
    },
    todo.failingItems !== null &&
      todo.failingItems > 0 && {
        key: "items",
        href: "/app/admin/items",
        text: t("todo.items", { count: todo.failingItems }),
      },
    todo.longSuspended > 0 && {
      key: "suspended",
      href: { pathname: "/app/admin/users", query: { filter: "suspended" } },
      text: t("todo.suspended", { count: todo.longSuspended }),
    },
  ].filter((entry) => entry !== false);

  const { firstSession, cost } = metrics;
  const median = firstSession.medianMinutes;
  const d7 = share(metrics.d7.met, metrics.d7.eligible);
  const d30 = share(metrics.d30.met, metrics.d30.eligible);

  const retentionBars: Bar[] = metrics.cohorts.flatMap((cohort) => {
    const month = monthLabel(cohort.month);
    const rows: Bar[] = [];
    const activated = share(cohort.activated, cohort.registered);
    rows.push({
      key: `${cohort.month}-act`,
      label: t("charts.retention.activated", { month }),
      value: (activated ?? 0) * 100,
      text: activated === null ? "—" : percent.format(activated),
    });
    for (const [key, window, target] of [
      ["d7", cohort.d7, METRIC_TARGETS.d7.share],
      ["d30", cohort.d30, METRIC_TARGETS.d30.share],
    ] as const) {
      const value = share(window.met, window.eligible);
      rows.push({
        key: `${cohort.month}-${key}`,
        label: `${key.toUpperCase()} · ${month}`,
        value: (value ?? 0) * 100,
        text: value === null ? t("charts.retention.open") : percent.format(value),
        goal: { value: target * 100, text: t("charts.goal", { value: percent.format(target) }) },
        tone: value === null ? undefined : value >= target ? "success" : "warning",
      });
    }
    return rows;
  });

  const peakCost = Math.max(weeklyTargetUsd ?? 0, ...costWeeks.map((w) => w.perActiveUserUsd ?? 0));
  const costBars: Bar[] = costWeeks.map((w) => ({
    key: w.week,
    label: t("charts.cost.week", { date: weekLabel(w.week) }),
    value: peakCost > 0 ? ((w.perActiveUserUsd ?? 0) / peakCost) * 90 : 0,
    text: w.perActiveUserUsd === null ? "—" : money(w.perActiveUserUsd),
    goal:
      weeklyTargetUsd !== null && peakCost > 0
        ? { value: (weeklyTargetUsd / peakCost) * 90, text: t("charts.goal", { value: money(weeklyTargetUsd) }) }
        : undefined,
    tone:
      w.perActiveUserUsd !== null && weeklyTargetUsd !== null
        ? w.perActiveUserUsd > weeklyTargetUsd
          ? "warning"
          : "success"
        : undefined,
  }));

  const mostItems = Math.max(1, ...itemsByBand.map((b) => b.published));
  const itemBars: Bar[] = itemsByBand.map((b) => ({
    key: b.band,
    label: b.band,
    // Stops short of full: the kit colours a full bar as done.
    value: (b.published / mostItems) * 90,
    text:
      b.failing === null
        ? t("charts.items.row", { published: b.published })
        : t("charts.items.rowChecked", { published: b.published, failing: b.failing }),
    tone: b.failing === null ? undefined : b.failing > 0 ? "warning" : "success",
  }));

  const examBars: Bar[] = metrics.exams.map((row) => ({
    key: row.band,
    label: row.band,
    value: row.attempts > 0 ? (row.passed / row.attempts) * 100 : 0,
    text: t("charts.exams.row", { passed: row.passed, failed: row.attempts - row.passed }),
    tone: row.passed * 2 >= row.attempts ? "success" : "warning",
  }));
  const examTotal = metrics.exams.reduce((t2, r) => t2 + r.attempts, 0);
  const examPassed = metrics.exams.reduce((t2, r) => t2 + r.passed, 0);

  const filters = (
    <nav aria-label={t("range.label")} className="flex flex-wrap gap-2" data-testid="overview-range">
      {OVERVIEW_RANGES.map((name) => (
        <LinkButton
          key={name}
          href={{ pathname: "/app/admin/overview", query: name === "30d" ? {} : { range: name } }}
          size="sm"
          variant="secondary"
          aria-current={range === name ? "page" : undefined}
          className={cn("rounded-pill", range === name && "border-brand bg-selected text-selected-foreground")}
        >
          {t(`range.${name}`)}
        </LinkButton>
      ))}
    </nav>
  );

  return (
    <>
      <AdminTitle aside={filters}>{t("title")}</AdminTitle>

      <Card className="mb-4 gap-3" data-testid="overview-todo">
        <h2 className={eyebrow}>{t("todo.title")}</h2>
        {todos.length === 0 ? (
          <p className={sub}>{t("todo.none")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {todos.map((entry) => (
              <li key={entry.key}>
                <Link
                  href={entry.href}
                  className="flex items-center justify-between gap-3 rounded-sm py-1.5 text-foreground no-underline hover:underline"
                >
                  {entry.text}
                  <Icon name="arrow-right" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {metrics.empty ? (
        <Card className="border-dashed" data-testid="overview-empty">
          <Empty>
            <EmptyHeader>
              {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
              <EmptyTitle render={<h2 />}>{t("empty.title")}</EmptyTitle>
              <EmptyDescription>{t("empty.body")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="overview-figures">
            <Card className="gap-1" data-testid="overview-first-session">
              <p className={eyebrow}>{t("figures.firstSession")}</p>
              <p className={figure}>{median === null ? "—" : minutes.format(Math.round(median))}</p>
              <p className={sub}>
                {firstSession.activated === 0
                  ? t("figures.firstSessionNone")
                  : t("figures.firstSessionSub", {
                      within: firstSession.withinTarget,
                      count: firstSession.activated,
                      minutes: METRIC_TARGETS.firstSessionMinutes,
                    })}
              </p>
            </Card>
            {(
              [
                ["d7", d7, metrics.d7, METRIC_TARGETS.d7],
                ["d30", d30, metrics.d30, METRIC_TARGETS.d30],
              ] as const
            ).map(([key, value, count, target]) => (
              <Card key={key} className="gap-1" data-testid={`overview-${key}`}>
                <p className={eyebrow}>{key.toUpperCase()}</p>
                <p className={figure}>{value === null ? "—" : percent.format(value)}</p>
                <p className={sub}>
                  {value === null
                    ? t("figures.open", { days: target.days })
                    : t("figures.retentionSub", { met: count.met, eligible: count.eligible })}
                </p>
                {value !== null && (
                  <p className="m-0 mt-1 flex">
                    <Badge variant={value >= target.share ? "success" : "warning"}>
                      {t(value >= target.share ? "figures.reached" : "figures.below", {
                        value: percent.format(target.share),
                      })}
                    </Badge>
                  </p>
                )}
              </Card>
            ))}
            <Card className="gap-1" data-testid="overview-cost">
              <p className={eyebrow}>{t("figures.cost")}</p>
              <p className={figure}>
                {cost === null || cost.perActiveUserUsd === null ? "—" : money(cost.perActiveUserUsd)}
              </p>
              <p className={sub}>
                {cost === null
                  ? t("figures.costNone")
                  : t("figures.costSub", { count: cost.activeUsers, limit: money(cost.thresholdUsd) })}
              </p>
              {cost !== null && cost.perActiveUserUsd !== null && (
                <p className="m-0 mt-1 flex">
                  <Badge variant={cost.overThreshold ? "warning" : "success"}>
                    {t(cost.overThreshold ? "figures.costReached" : "figures.costOk")}
                  </Badge>
                </p>
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2" data-testid="overview-charts">
            <Card className="gap-3" data-testid="overview-chart-retention">
              <h2 className={eyebrow}>{t("charts.retention.title")}</h2>
              <p className={sub}>
                {d7 === null && d30 === null
                  ? t("charts.retention.summaryOpen")
                  : t("charts.retention.summary", {
                      d7: d7 === null ? "—" : percent.format(d7),
                      d30: d30 === null ? "—" : percent.format(d30),
                    })}
              </p>
              <Bars bars={retentionBars} />
            </Card>

            <Card className="gap-3" data-testid="overview-chart-cost">
              <h2 className={eyebrow}>{t("charts.cost.title")}</h2>
              <p className={sub}>
                {weeklyTargetUsd === null
                  ? t("charts.cost.summaryNoGoal")
                  : t("charts.cost.summary", {
                      over: costWeeks.filter((w) => (w.perActiveUserUsd ?? 0) > weeklyTargetUsd).length,
                      weeks: costWeeks.length,
                    })}
              </p>
              <Bars bars={costBars} />
            </Card>

            <Card className="gap-3" data-testid="overview-chart-items">
              <h2 className={eyebrow}>{t("charts.items.title")}</h2>
              <p className={sub}>
                {t("charts.items.summary", { count: itemsByBand.reduce((n, b) => n + b.published, 0) })}
              </p>
              <Bars bars={itemBars} />
              <p className="m-0 text-caption text-muted-foreground">
                {checks === null
                  ? t("charts.items.pending")
                  : t(checks.stale ? "charts.items.checkedStale" : "charts.items.checked", {
                      date: checkDate.format(checks.at),
                    })}
              </p>
            </Card>

            <Card className="gap-3" data-testid="overview-chart-exams">
              <h2 className={eyebrow}>{t("charts.exams.title")}</h2>
              <p className={sub}>
                {examTotal === 0
                  ? t("charts.exams.none")
                  : t("charts.exams.summary", { passed: examPassed, count: examTotal })}
              </p>
              {examBars.length > 0 && <Bars bars={examBars} />}
            </Card>
          </div>
          <p className={sub}>{t("note", { zone: metrics.timeZone })}</p>
        </div>
      )}
    </>
  );
}
