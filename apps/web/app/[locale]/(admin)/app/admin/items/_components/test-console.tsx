"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CodeBlock, CodeBlockContent, CodeBlockHeader, CodeBlockTitle } from "@/components/ui/code-block";
import { Icon } from "@/components/ui/icon";
import { TestResult, TestResults } from "@/components/ui/test-results";
import { Link } from "@/i18n/navigation";
import { type RunItemState, runItemAction } from "../actions";

const idle: RunItemState = { status: "idle" };
const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * I3's console: runs the reference solution of one item against its tests in the server sandbox and lists one row per
 * test, green or red, with what was expected and received for each failure.
 */
export function TestConsole({
  itemId,
  repoUrl,
  solution,
}: {
  itemId: string;
  repoUrl: string;
  solution: string | null;
}) {
  const t = useTranslations("AdminItems.console");
  const locale = useLocale();
  const [state, action, pending] = useActionState(runItemAction, idle);
  const report = state.status === "done" ? state.report : null;
  const failed = report?.tests.filter((test) => !test.passed).length ?? 0;

  return (
    <Card data-testid="test-console" className="gap-3">
      <p className={eyebrow}>{t("eyebrow", { id: itemId })}</p>
      <p className="m-0 text-sm text-muted-foreground">{t("intro")}</p>
      {solution !== null && (
        <CodeBlock data-testid="reference-solution">
          <CodeBlockHeader>
            <CodeBlockTitle>{t("solution")}</CodeBlockTitle>
          </CodeBlockHeader>
          <CodeBlockContent role="region" aria-label={t("solution")}>
            {solution}
          </CodeBlockContent>
        </CodeBlock>
      )}

      {state.status === "error" && (
        <Alert variant="destructive" appearance="soft" live>
          <AlertTitle>{t("failed")}</AlertTitle>
        </Alert>
      )}
      {report && (
        <>
          {report.status !== "ok" && (
            <Alert variant="warning" appearance="soft" live data-testid="console-status">
              <AlertTitle>{t(`status.${report.status}`)}</AlertTitle>
              {report.error && <AlertDescription className="font-mono">{report.error}</AlertDescription>}
            </Alert>
          )}
          <TestResults
            aria-live="polite"
            title={t(failed === 0 && report.status === "ok" ? "allPassed" : "someFailed", { count: failed })}
          >
            {report.tests.map((test) => (
              <TestResult
                key={test.name}
                status={test.passed ? "passed" : "failed"}
                name={test.name}
                labels={{
                  passed: t("passed"),
                  failed: t("failedTest"),
                  expected: t("expected"),
                  received: t("received"),
                }}
                {...(test.passed ? {} : { expected: test.expected ?? "", received: test.received ?? "" })}
              />
            ))}
          </TestResults>
        </>
      )}

      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="item" value={itemId} />
        <input type="hidden" name="locale" value={locale} />
        <Button type="submit" disabled={pending}>
          <Icon name="play" />
          {pending ? t("running") : report ? t("runAgain") : t("run")}
        </Button>
        <Link
          href={{ pathname: "/app/admin/items/draft", query: { id: itemId } }}
          className={buttonClass({ variant: "outline" })}
        >
          {t("newVersion")}
        </Link>
        <a href={repoUrl} target="_blank" rel="noreferrer" className={buttonClass({ variant: "outline" })}>
          {t("openRepo")}
        </a>
      </form>
    </Card>
  );
}
