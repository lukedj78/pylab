import { AI_CALLS, type AiPurpose, aiPurposes, effortOf, readBudgetConfig } from "@pylab/agent-kit";
import { getDb } from "@pylab/db";
import { aiSpendDashboard, sandboxUsageOverview } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { callerCan, requirePermission } from "@/lib/access";
import { AdminTitle } from "../_components/admin-skeleton";
import { RecordCard, RecordCards } from "../_components/record-cards";
import { ProjectCapForm } from "./_components/project-cap-form";
import { SpendChart } from "./_components/spend-chart";
import { ThresholdForm } from "./_components/threshold-form";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminSpend" });
  return { title: t("title") };
}

const PURPOSES: string[] = aiPurposes;
const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * I4, AI spend: this month against the monthly budget, today, the cost per active user, the last 7 days and the month by
 * function, all summed from the `ai_usage` ledger (the same rows as the `[ai-spend]` log lines). Estimates at list
 * prices, in US dollars as the ledger keeps them. Permission aiSpend:read.
 */
export default async function AdminSpendPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { aiSpend: ["read"] }, "/app/admin/spend");
  const t = await getTranslations("AdminSpend");
  const db = getDb();
  const [spend, sandbox, canConfigure] = await Promise.all([
    aiSpendDashboard(actor, { db, budget: readBudgetConfig() }),
    sandboxUsageOverview(actor, { db }),
    callerCan({ aiSpend: ["read", "configure"] }),
  ]);

  const money = (usd: number) => {
    const digits = usd > 0 && usd < 0.01 ? 4 : 2;
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(usd);
  };
  const euro = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" });
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const number = new Intl.NumberFormat(locale);
  const longDay = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(locale, { day: "numeric", timeZone: "UTC" });

  const { budget } = spend;
  const known = (key: string, names: string[]) => names.includes(key);
  const functionName = (row: { purpose: string | null; task: string }) =>
    row.purpose && known(row.purpose, PURPOSES)
      ? t(`purposes.${row.purpose}`)
      : known(row.task, ["chat", "generate", "assess", "review"])
        ? t(`tasks.${row.task}`)
        : row.task;
  // A bad AI_EFFORT_* value must not take the page down: fall back to the table's effort.
  const safeEffort = (purpose: AiPurpose) => {
    try {
      return effortOf(purpose);
    } catch {
      return AI_CALLS[purpose].effort;
    }
  };
  // "Haiku · basso": the family of the model id and the effort the call's purpose runs at (AI_CALLS).
  const modelName = (row: { purpose: string | null; model: string }) => {
    if (!row.model) return "—"; // a function that has not been called yet has no model
    const family = /(haiku|sonnet|opus|fable)/i.exec(row.model)?.[1];
    const name = family ? family.charAt(0).toUpperCase() + family.slice(1).toLowerCase() : row.model;
    return row.purpose && known(row.purpose, PURPOSES)
      ? `${name} · ${t(`efforts.${safeEffort(row.purpose as AiPurpose)}`)}`
      : name;
  };
  const empty = spend.monthCalls === 0;

  return (
    <>
      <AdminTitle>{t("title")}</AdminTitle>

      {budget.state === "warn" || budget.state === "over" ? (
        <Alert variant="warning" appearance="soft" live className="mb-4" data-testid="spend-budget-alert">
          <AlertTitle>{budget.state === "over" ? t("alert.overTitle") : t("alert.warnTitle")}</AlertTitle>
          <AlertDescription>
            {t("alert.body", {
              spent: money(budget.anthropicUsd),
              limit: money(budget.limitUsd ?? 0),
              share: percent.format(budget.share ?? 0),
            })}
          </AlertDescription>
        </Alert>
      ) : null}

      {sandbox.state !== "ok" ? (
        <Alert variant="warning" appearance="soft" live className="mb-4" data-testid="sandbox-alert">
          <AlertTitle>{sandbox.state === "over" ? t("sandbox.overTitle") : t("sandbox.warnTitle")}</AlertTitle>
          <AlertDescription>
            {t("sandbox.alertBody", {
              used: number.format(sandbox.used),
              limit: number.format(sandbox.allowance),
              share: percent.format(sandbox.share),
            })}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card data-testid="sandbox-usage" className="mb-4 gap-1">
        <p className={eyebrow}>{t("sandbox.title")}</p>
        <p className="m-0 text-heading-sm font-bold text-foreground">
          {t("sandbox.used", {
            used: number.format(sandbox.used),
            limit: number.format(sandbox.allowance),
            share: percent.format(sandbox.share),
          })}
        </p>
        <p className="m-0 text-sm text-muted-foreground">
          {t("sandbox.body", { limit: number.format(sandbox.allowance) })}
        </p>
      </Card>

      {canConfigure && (
        <Card className="mb-4 gap-2 p-5" data-testid="spend-threshold">
          <p className={eyebrow}>{t("threshold.eyebrow")}</p>
          <ThresholdForm value={spend.thresholdUsd} />
          <p className="m-0 text-caption text-muted-foreground">{t("threshold.help")}</p>
        </Card>
      )}

      <Card className="mb-4 gap-2 p-5" data-testid="spend-ai-project">
        <p className={eyebrow}>{t("projectCap.eyebrow")}</p>
        {canConfigure ? (
          <ProjectCapForm value={spend.projectCapEur} />
        ) : (
          <p className="m-0 text-heading-sm font-bold text-foreground" data-testid="spend-project-cap-value">
            {euro.format(spend.projectCapEur)}
          </p>
        )}
        <p className="m-0 text-caption text-muted-foreground">
          {t("projectCap.help", {
            cap: euro.format(spend.projectCapEur),
            usd: money(spend.projectCapUsd),
            rate: number.format(spend.usdPerEur),
          })}
        </p>
        <p className="m-0 text-sm text-foreground" data-testid="spend-ai-project-month">
          {t("projectCap.month", {
            name: t("purposes.ai_project"),
            calls: spend.project.calls,
            cost: money(spend.project.usd),
            eur: euro.format(spend.project.eur),
          })}
        </p>
      </Card>

      {empty ? (
        <Card className="border-dashed" data-testid="spend-empty">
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
          <div className="grid gap-4 sm:grid-cols-3">
            <Card data-testid="spend-month" className="gap-1">
              <p className={eyebrow}>{t("month")}</p>
              <p className="m-0 text-heading-sm font-bold text-foreground">{money(spend.monthUsd)}</p>
              <p className="m-0 text-sm text-muted-foreground">
                {budget.limitUsd
                  ? t("budget", { limit: money(budget.limitUsd), share: percent.format(budget.share ?? 0) })
                  : t("noBudget")}
              </p>
            </Card>
            <Card data-testid="spend-today" className="gap-1">
              <p className={eyebrow}>{t("today")}</p>
              <p className="m-0 text-heading-sm font-bold text-foreground">{money(spend.todayUsd)}</p>
              <p className="m-0 text-sm text-muted-foreground">{t("calls", { count: spend.todayCalls })}</p>
            </Card>
            <Card data-testid="spend-per-user" className="gap-1">
              <p className={eyebrow}>{t("perUser")}</p>
              <p className="m-0 text-heading-sm font-bold text-foreground">
                {spend.perActiveUserUsd === null ? "—" : money(spend.perActiveUserUsd)}
              </p>
              <p className="m-0 text-sm text-muted-foreground">{t("users", { count: spend.activeUsers })}</p>
              <p
                className="m-0 flex items-center gap-2 text-sm text-muted-foreground"
                data-testid="spend-threshold-status"
              >
                {spend.overThreshold ? (
                  <Badge variant="warning">{t("threshold.reached", { limit: money(spend.thresholdUsd) })}</Badge>
                ) : (
                  t("threshold.target", { limit: money(spend.thresholdUsd) })
                )}
              </p>
            </Card>
          </div>

          <Card data-testid="spend-days">
            <p className={eyebrow}>{t("last7")}</p>
            <SpendChart
              bars={spend.days.map((d) => ({
                key: d.day,
                label: weekday.format(new Date(`${d.day}T00:00:00Z`)),
                ariaLabel: t("dayLabel", { day: longDay.format(new Date(`${d.day}T00:00:00Z`)), cost: money(d.usd) }),
                valueText: money(d.usd),
                usd: d.usd,
              }))}
            />
          </Card>

          <Card className="gap-0 overflow-x-auto p-0 max-md:hidden">
            <Table appearance="plain" data-testid="spend-functions">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.function")}</TableHead>
                  <TableHead>{t("columns.model")}</TableHead>
                  <TableHead>{t("columns.calls")}</TableHead>
                  <TableHead>{t("columns.cost")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {spend.functions.map((row) => (
                  <TableRow key={`${row.purpose ?? ""}:${row.task}:${row.model}`} data-testid="spend-function-row">
                    <TableCell className="text-foreground">{functionName(row)}</TableCell>
                    <TableCell title={row.model}>{modelName(row)}</TableCell>
                    <TableCell>{number.format(row.calls)}</TableCell>
                    <TableCell>{money(row.usd)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <RecordCards data-testid="spend-functions-cards">
            {spend.functions.map((row) => (
              <RecordCard
                key={`${row.purpose ?? ""}:${row.task}:${row.model}`}
                data-testid="spend-function-card"
                lines={[
                  { label: t("columns.function"), value: functionName(row) },
                  { label: t("columns.model"), value: modelName(row) },
                  { label: t("columns.calls"), value: number.format(row.calls) },
                  { label: t("columns.cost"), value: money(row.usd) },
                ]}
              />
            ))}
          </RecordCards>
          {spend.unpricedCalls > 0 && (
            <p className="m-0 text-sm text-muted-foreground">{t("unpriced", { count: spend.unpricedCalls })}</p>
          )}
          <p className="m-0 text-sm text-muted-foreground">{t("note")}</p>
        </div>
      )}
    </>
  );
}
