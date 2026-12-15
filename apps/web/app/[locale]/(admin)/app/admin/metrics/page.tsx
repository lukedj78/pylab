import { readBudgetConfig } from "@pylab/agent-kit";
import { readAdminEnv } from "@pylab/config";
import { getDb } from "@pylab/db";
import { type AdminMetrics, adminMetrics, METRIC_TARGETS } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/access";
import { AdminTitle } from "../_components/admin-skeleton";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminMetrics" });
  return { title: t("title") };
}

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";
const figure = "m-0 text-heading-sm font-bold text-foreground";
const sub = "m-0 text-sm text-muted-foreground";

/** The band an exam promotes to: P1's exam leads to P2. The top band has no exam. */
const examLabel = (band: string) => {
  const next = /^P(\d)$/.exec(band);
  return next ? `${band} → P${Number(next[1]) + 1}` : band;
};

/**
 * I5, Measures: the success measures of the PRD summed from the tables the app already keeps. The funnel by registration
 * month, D7 and D30 against their targets, the time to the first session, the exams of the month by band and the AI
 * cost per active user. Counts and percentages only; the admins are left out. Permission metrics:read.
 */
export default async function AdminMetricsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { metrics: ["read"] }, "/app/admin/metrics");
  const t = await getTranslations("AdminMetrics");
  const metrics = await adminMetrics(actor, {
    db: getDb(),
    budget: readBudgetConfig(),
    adminEmails: readAdminEnv().ADMIN_EMAILS,
  });

  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const number = new Intl.NumberFormat(locale);
  const minutes = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "minute",
    unitDisplay: "short",
    maximumFractionDigits: 0,
  });
  const monthName = (month: string) =>
    new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(
      new Date(`${month}-01T00:00:00Z`),
    );
  const monthOnly = (month: string) =>
    new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
  const money = (usd: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(usd);

  const { firstSession, cost } = metrics;
  const median = firstSession.medianMinutes;
  const targetMinutes = METRIC_TARGETS.firstSessionMinutes;

  return (
    <>
      <AdminTitle>{t("title")}</AdminTitle>

      {metrics.empty ? (
        <Card className="border-dashed" data-testid="metrics-empty">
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card data-testid="metrics-first-session" className="gap-1">
              <p className={eyebrow}>{t("firstSession.eyebrow")}</p>
              <p className={figure}>{median === null ? "—" : minutes.format(Math.round(median))}</p>
              <p className={sub}>
                {median === null ? t("firstSession.none") : t("firstSession.sub", { count: firstSession.activated })}
              </p>
              {median !== null && (
                <p className="m-0 mt-1 flex">
                  <Badge variant={median <= targetMinutes ? "success" : "warning"}>
                    {t(median <= targetMinutes ? "firstSession.within" : "firstSession.over", {
                      minutes: targetMinutes,
                    })}
                  </Badge>
                </p>
              )}
            </Card>
            <RetentionCard testId="metrics-d7" label="D7" metrics={metrics} window="d7" percent={percent} t={t} />
            <RetentionCard testId="metrics-d30" label="D30" metrics={metrics} window="d30" percent={percent} t={t} />
            {cost && (
              <Card data-testid="metrics-cost" className="gap-1">
                <p className={eyebrow}>{t("cost.eyebrow")}</p>
                <p className={figure}>{cost.perActiveUserUsd === null ? "—" : money(cost.perActiveUserUsd)}</p>
                <p className={sub}>{t("cost.sub", { count: cost.activeUsers, limit: money(cost.thresholdUsd) })}</p>
                {cost.perActiveUserUsd !== null && (
                  <p className="m-0 mt-1 flex">
                    <Badge variant={cost.overThreshold ? "warning" : "success"}>
                      {t(cost.overThreshold ? "cost.reached" : "cost.ok")}
                    </Badge>
                  </p>
                )}
              </Card>
            )}
          </div>

          <Card className="gap-0 overflow-hidden p-0" data-testid="metrics-funnel">
            <p className={`${eyebrow} px-5 pt-5 pb-3`}>{t("funnel.eyebrow")}</p>
            <Table appearance="plain">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("funnel.columns.month")}</TableHead>
                  <TableHead>{t("funnel.columns.invited")}</TableHead>
                  <TableHead>{t("funnel.columns.registered")}</TableHead>
                  <TableHead>{t("funnel.columns.placement")}</TableHead>
                  <TableHead>{t("funnel.columns.activated")}</TableHead>
                  <TableHead>{t("funnel.columns.d7", { share: percent.format(METRIC_TARGETS.d7.share) })}</TableHead>
                  <TableHead>{t("funnel.columns.d30", { share: percent.format(METRIC_TARGETS.d30.share) })}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metrics.cohorts.map((cohort) => (
                  <TableRow key={cohort.month} data-testid="metrics-cohort-row">
                    <TableCell className="font-medium text-foreground">{monthName(cohort.month)}</TableCell>
                    <TableCell>{number.format(cohort.invited)}</TableCell>
                    <TableCell>{number.format(cohort.registered)}</TableCell>
                    <TableCell>
                      <Counted count={cohort.placementDone} of={cohort.registered} number={number} percent={percent} />
                    </TableCell>
                    <TableCell>
                      <Counted count={cohort.activated} of={cohort.registered} number={number} percent={percent} />
                    </TableCell>
                    <TableCell>
                      <Window
                        count={cohort.d7}
                        target={METRIC_TARGETS.d7.share}
                        open={t("funnel.open")}
                        number={number}
                        percent={percent}
                      />
                    </TableCell>
                    <TableCell>
                      <Window
                        count={cohort.d30}
                        target={METRIC_TARGETS.d30.share}
                        open={t("funnel.open")}
                        number={number}
                        percent={percent}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <Card className="gap-0 overflow-hidden p-0" data-testid="metrics-exams">
            <p className={`${eyebrow} px-5 pt-5 pb-3`}>{t("exams.eyebrow", { month: monthOnly(metrics.month) })}</p>
            {metrics.exams.length === 0 ? (
              <p className={`${sub} px-5 pb-5`}>{t("exams.none", { month: monthOnly(metrics.month) })}</p>
            ) : (
              <Table appearance="plain">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("exams.columns.band")}</TableHead>
                    <TableHead>{t("exams.columns.attempts")}</TableHead>
                    <TableHead>{t("exams.columns.passed")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {metrics.exams.map((row) => (
                    <TableRow key={row.band} data-testid="metrics-exam-row">
                      <TableCell className="font-medium text-foreground">{examLabel(row.band)}</TableCell>
                      <TableCell>{number.format(row.attempts)}</TableCell>
                      <TableCell>
                        <Counted count={row.passed} of={row.attempts} number={number} percent={percent} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          <p className={sub}>{t("note", { zone: metrics.timeZone })}</p>
        </div>
      )}
    </>
  );
}

type Translate = Awaited<ReturnType<typeof getTranslations<"AdminMetrics">>>;
type Formats = { number: Intl.NumberFormat; percent: Intl.NumberFormat };

/** A count and, beside it, its share of the whole. */
function Counted({ count, of, number, percent }: { count: number; of: number } & Formats) {
  return (
    <>
      {number.format(count)}
      {of > 0 && <span className="ms-2 text-muted-foreground">{percent.format(count / of)}</span>}
    </>
  );
}

/** D7 or D30 of one month: how many of those whose window closed reached it, and whether that meets the target. */
function Window({
  count,
  target,
  open,
  number,
  percent,
}: { count: AdminMetrics["d7"]; target: number; open: string } & Formats) {
  if (count.eligible === 0) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="sr-only">{open}</span>
      </>
    );
  }
  const share = count.met / count.eligible;
  return (
    <span className="inline-flex items-center gap-2">
      {number.format(count.met)}/{number.format(count.eligible)}
      <Badge variant={share >= target ? "success" : "warning"}>{percent.format(share)}</Badge>
    </span>
  );
}

/** The D7 or D30 figure: the share of the people whose window is over, against the PRD's target. */
function RetentionCard({
  testId,
  label,
  metrics,
  window: key,
  percent,
  t,
}: {
  testId: string;
  label: string;
  metrics: AdminMetrics;
  window: "d7" | "d30";
  percent: Intl.NumberFormat;
  t: Translate;
}) {
  const target = METRIC_TARGETS[key];
  const count = metrics[key];
  const share = count.eligible > 0 ? count.met / count.eligible : null;
  return (
    <Card data-testid={testId} className="gap-1">
      <p className={eyebrow}>{label}</p>
      <p className={figure}>{share === null ? "—" : percent.format(share)}</p>
      <p className={sub}>
        {share === null
          ? t("retention.open", { days: target.days })
          : t("retention.sub", {
              met: count.met,
              eligible: count.eligible,
              sessions: target.sessions,
              days: target.days,
            })}
      </p>
      {share !== null && (
        <p className="m-0 mt-1 flex">
          <Badge variant={share >= target.share ? "success" : "warning"}>
            {t(share >= target.share ? "retention.reached" : "retention.below", {
              share: percent.format(target.share),
            })}
          </Badge>
        </p>
      )}
    </Card>
  );
}
