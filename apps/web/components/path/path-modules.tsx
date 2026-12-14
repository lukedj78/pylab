"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

type Status = "done" | "current" | "upcoming";

export type PathStepRow = {
  readonly id: string;
  readonly title: string;
  readonly status: Status;
  readonly project: boolean;
};

export type PathModuleRow = {
  readonly id: string;
  readonly title: string;
  readonly status: Status;
  /** Lessons only: the module's closing project is counted apart. */
  readonly lessons: number;
  readonly lessonsDone: number;
  readonly steps: readonly PathStepRow[];
};

/** The status ring of a module or a step (DESIGN.md, Objective Row): empty, in progress in Run Cyan, done in Pass Green. */
export function StatusRing({
  status,
  square = false,
  size = "md",
}: {
  status: Status;
  square?: boolean;
  size?: "sm" | "md";
}) {
  const box = size === "md" ? "size-[22px]" : "size-5";
  if (status === "done") {
    return (
      <span
        aria-hidden
        className={cn(
          "grid shrink-0 place-items-center rounded-full bg-success text-success-foreground [--icon-size:12px]",
          box,
        )}
      >
        <Icon name="check" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "shrink-0 border",
        box,
        square ? "rounded-(--radius-check)" : "rounded-full",
        status === "current" ? "border-2 border-brand bg-selected" : "border-halo",
      )}
    />
  );
}

/** A module's lessons: the done ones and today's open again (going back is always allowed), the next ones are named. */
function StepList({ steps }: { steps: readonly PathStepRow[] }) {
  const t = useTranslations("Path");
  return (
    <ol className="m-0 flex list-none flex-col gap-1 p-0">
      {steps.map((step) => (
        <li
          key={step.id}
          aria-current={step.status === "current" ? "step" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-(--radius-sm) px-2.5 py-2 text-sm",
            step.status === "current" && "bg-selected font-label",
            step.status === "upcoming" && "text-muted-foreground",
          )}
          data-testid="path-step"
        >
          <StatusRing status={step.status} square={step.project && step.status !== "done"} size="sm" />
          <span className="min-w-0 flex-1">
            {step.status === "upcoming" ? (
              step.title
            ) : (
              <Link href={`/app/lesson/${step.id}`} className="text-foreground no-underline hover:underline">
                {step.title}
              </Link>
            )}
            <span className="sr-only"> · {t(`stepStatus.${step.status}`)}</span>
          </span>
          {step.status === "current" ? (
            <span className="font-mono text-caption text-(--link)">{t("todayTag")}</span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function ModuleHead({ module: entry, after }: { module: PathModuleRow; after?: ReactNode }) {
  const t = useTranslations("Path");
  const detail =
    entry.status === "done"
      ? t("moduleDone", { total: entry.lessons })
      : entry.status === "current"
        ? t("moduleProgress", { done: entry.lessonsDone, total: entry.lessons })
        : t("moduleLessons", { count: entry.lessons });
  return (
    <span className="flex w-full items-center gap-4">
      <StatusRing status={entry.status} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-heading text-base">{entry.title}</span>
        <span className="text-sm text-muted-foreground">{detail}</span>
      </span>
      {entry.status === "done" ? (
        <Badge variant="success" shape="square" className="font-mono">
          {t("status.done")}
        </Badge>
      ) : entry.status === "current" ? (
        <Badge variant="info" shape="square" className="font-mono">
          {t("status.current")}
        </Badge>
      ) : null}
      {after}
    </span>
  );
}

/**
 * D1's modules, in path order: the current one open on its lessons, a done one folded (it opens to go back to a
 * lesson), the next ones named with their size.
 */
export function PathModules({ modules }: { modules: readonly PathModuleRow[] }) {
  const t = useTranslations("Path");
  return (
    <ol className="m-0 flex list-none flex-col gap-4 p-0" aria-label={t("modulesLabel")}>
      {modules.map((entry) => (
        <li key={entry.id} data-testid="path-module" data-status={entry.status}>
          <Card size="sm" className="gap-3">
            {entry.status === "done" ? (
              <Collapsible gap="sm" className="justify-items-stretch">
                <CollapsibleTrigger variant="heading" className="items-center" data-testid="path-module-toggle">
                  <ModuleHead module={entry} />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <StepList steps={entry.steps} />
                </CollapsibleContent>
              </Collapsible>
            ) : (
              <>
                <h2 className="m-0 font-[inherit] text-[length:inherit]">
                  <ModuleHead module={entry} />
                </h2>
                {entry.status === "current" ? <StepList steps={entry.steps} /> : null}
              </>
            )}
          </Card>
        </li>
      ))}
    </ol>
  );
}
