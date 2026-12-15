"use client";

import type { Localized } from "@pylab/curriculum";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { answerAction } from "@/app/[locale]/app/lesson/[id]/actions";
import { Button } from "@/components/ui/button";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import { renameTracebackFile } from "@/components/ui/traceback-parse";
import { ClosedChoices, ClosedFeedback } from "./closed-choices";
import type { ClosedClientItem, LessonContext } from "./types";

const eyebrowClass = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * A closed item (multiple choice, predict the output): pick an option, Check; the key is on the server. Right or
 * wrong, the reason comes with the answer and the lesson goes on: one answer is enough, never tedious.
 */
export function ClosedItem({
  item,
  eyebrow,
  context,
  answered,
  onNext,
  nextLabel,
  moving,
}: {
  item: ClosedClientItem;
  eyebrow: string;
  context: LessonContext;
  answered: boolean;
  onNext: () => void;
  nextLabel: string;
  moving: boolean;
}) {
  const t = useTranslations("Lesson");
  const { lang } = context;
  const [choice, setChoice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ correct: boolean; answer: number; rationale: Localized } | null>(null);
  const [failed, setFailed] = useState(false);

  const check = async () => {
    if (choice === null) return;
    setChecking(true);
    setFailed(false);
    const response = await answerAction(context.lessonId, item.id, Number(choice));
    setChecking(false);
    if (!response.ok) {
      if (response.error === "session") context.onSessionLost();
      else setFailed(true);
      return;
    }
    setResult(response.value);
    context.onResolved(item.id);
    context.onMilestones(response.value.newMilestones);
  };

  return (
    <>
      <section className="flex min-w-0 flex-col gap-4">
        <p className={eyebrowClass}>{eyebrow}</p>
        <h1 className="m-0 font-heading text-heading">{item.title[lang]}</h1>
        <p className="m-0 text-body">{item.prompt[lang]}</p>
        {item.code ? (
          <CodeBlock>
            <CodeBlockContent>{renameTracebackFile(item.code, "main.py", t("exerciseFile"))}</CodeBlockContent>
          </CodeBlock>
        ) : null}
      </section>
      <section className="flex min-w-0 flex-col gap-4">
        <ClosedChoices item={item} lang={lang} choice={choice} onChoice={setChoice} result={result} />
        {result ? <ClosedFeedback correct={result.correct} rationale={result.rationale[lang]} /> : null}
        {failed ? <p className="m-0 text-sm text-destructive">{t("checkFailed")}</p> : null}
        <div className="flex justify-end gap-3">
          {result || answered ? (
            <Button variant="brand" onClick={onNext} pending={moving} data-testid="next-step">
              {nextLabel}
            </Button>
          ) : (
            <Button
              variant="brand"
              onClick={check}
              disabled={choice === null || !context.online}
              pending={checking}
              data-testid="check"
            >
              {t("check")}
            </Button>
          )}
        </div>
      </section>
    </>
  );
}
