"use client";

import { explainCommonError } from "@pylab/feedback";
import type { PythonError } from "@pylab/sandbox";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/icon";
import { Traceback } from "@/components/ui/traceback";
import { renameTracebackFile } from "@/components/ui/traceback-parse";
import type { Lang } from "./types";

/**
 * C3, the error explained: one sentence in plain words (from the static map of the common errors, without a model),
 * Python's own message folded away, one click to open, and the tutor for the rest. The editor marks the line.
 */
export function ErrorPanel({
  error,
  lang,
  onLineSelect,
  onAskTutor,
}: {
  error: PythonError;
  lang: Lang;
  onLineSelect?: (line: number) => void;
  onAskTutor?: () => void;
}) {
  const t = useTranslations("Lesson");
  const [open, setOpen] = useState(false);
  const common = explainCommonError(error);
  // The sandbox runs the code as main.py; the learner knows it as the editor tab's name.
  const traceback = renameTracebackFile(
    error.traceback || `${error.type}: ${error.message}`,
    "main.py",
    t("exerciseFile"),
  );
  return (
    <section
      role="alert"
      data-testid="error-panel"
      className="flex gap-3 rounded-(--radius-surface) bg-destructive-soft p-4 tone-danger"
    >
      <span className="grid size-6 flex-none place-items-center rounded-full bg-destructive text-destructive-foreground [--icon-size:14px]">
        <Icon name="circle-alert" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="m-0">
          <b className="text-destructive">{error.line ? t("stoppedAtLine", { line: error.line }) : t("stopped")}</b>{" "}
          {common ? common.explanation[lang] : t("genericError", { type: error.type })}
        </p>
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground [--icon-size:14px]">
            <Icon name="chevron-right" className={open ? "rotate-90" : undefined} />
            {t("originalMessage")}
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-2">
            <Traceback
              traceback={traceback}
              onLineSelect={onLineSelect ? (line) => onLineSelect(line) : undefined}
              labels={{
                frame: (frame) =>
                  frame.name
                    ? t("frame", { line: frame.line, name: frame.name })
                    : t("frameLine", { line: frame.line }),
                goTo: t("goTo"),
                explain: t("explain"),
                showRaw: t("showRaw"),
                hideRaw: t("hideRaw"),
                hiddenFrames: (count) => t("hiddenFrames", { count }),
              }}
            />
          </CollapsibleContent>
        </Collapsible>
        {onAskTutor ? (
          <Button
            variant="link"
            size="inline"
            onClick={onAskTutor}
            className="w-fit text-start text-sm text-violet"
            data-testid="explain-error"
          >
            {t("askTutorExplain")}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
