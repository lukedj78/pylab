"use client";

import { CONTENT_CHECKS, type ContentCheckName } from "@pylab/services/content-checks";
import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type CheckAllState, checkAllAction } from "../actions";

const idle: CheckAllState = { status: "idle" };
const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";
const known = new Set<string>(CONTENT_CHECKS);

/**
 * I3, "Check everything" (#7): runs the content checks on the published release (every bank, every lesson) on our own
 * server, without the sandbox, and lists what fails by id and check.
 */
export function ContentCheck() {
  const t = useTranslations("AdminItems.check");
  const locale = useLocale();
  const [state, action, pending] = useActionState(checkAllAction, idle);
  const report = state.status === "done" ? state.report : null;

  return (
    <Card data-testid="content-check" className="mb-4 gap-3">
      <p className={eyebrow}>{t("eyebrow")}</p>
      <p className="m-0 text-sm text-muted-foreground">{t("intro")}</p>

      {state.status === "error" && (
        <Alert variant="destructive" appearance="soft" live>
          <AlertTitle>{t("failed")}</AlertTitle>
        </Alert>
      )}
      {report?.ok && (
        <Alert variant="success" appearance="soft" live data-testid="content-check-ok">
          <AlertTitle>{t("ok", { release: report.release })}</AlertTitle>
          <AlertDescription>
            {t("okDetail", { runs: report.runs, scanned: report.scanned, seconds: Math.round(report.ms / 1000) })}
          </AlertDescription>
        </Alert>
      )}
      {report && !report.ok && (
        <>
          <Alert variant="warning" appearance="soft" live data-testid="content-check-problems">
            <AlertTitle>{t("problems", { count: report.problems.length, release: report.release })}</AlertTitle>
          </Alert>
          <div className="overflow-x-auto">
            <Table appearance="plain">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.id")}</TableHead>
                  <TableHead>{t("columns.check")}</TableHead>
                  <TableHead>{t("columns.detail")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.problems.map((problem) => (
                  <TableRow key={`${problem.id} ${problem.check}`} data-testid="content-check-problem">
                    <TableCell className="font-mono text-foreground">{problem.id}</TableCell>
                    <TableCell>
                      {known.has(problem.check) ? t(`checks.${problem.check as ContentCheckName}`) : problem.check}
                    </TableCell>
                    <TableCell className="font-mono text-muted-foreground">{problem.detail}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="locale" value={locale} />
        <Button type="submit" disabled={pending}>
          <Icon name="badge-check" />
          {pending ? t("running") : report ? t("runAgain") : t("run")}
        </Button>
      </form>
    </Card>
  );
}
