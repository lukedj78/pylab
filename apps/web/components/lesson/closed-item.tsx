"use client";

import type { Localized } from "@pylab/curriculum";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { answerAction } from "@/app/[locale]/app/lesson/[id]/actions";
import { Button } from "@/components/ui/button";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import { Icon } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/cn";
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
  const options = item.options.map((option) => (typeof option === "string" ? option : option[lang]));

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
            <CodeBlockContent>{item.code}</CodeBlockContent>
          </CodeBlock>
        ) : null}
      </section>
      <section className="flex min-w-0 flex-col gap-4">
        <RadioGroup
          value={choice ?? ""}
          onValueChange={(value) => {
            if (!result && typeof value === "string") setChoice(value);
          }}
          aria-label={item.prompt[lang]}
          className="gap-2"
        >
          {options.map((option, index) => {
            const value = String(index);
            const right = result && result.answer === index;
            const wrong = result && !result.correct && choice === value;
            return (
              <Label
                key={value}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-(--radius-surface) border border-halo bg-card px-4 py-3",
                  item.kind === "predict_output" && "font-mono whitespace-pre-wrap",
                  right && "border-success bg-success-soft",
                  wrong && "border-destructive bg-destructive-soft",
                )}
              >
                <RadioGroupItem value={value} disabled={Boolean(result)} />
                <span className="flex-1">{option}</span>
                {right ? <Icon name="check" className="text-success" /> : null}
                {wrong ? <Icon name="x" className="text-destructive" /> : null}
              </Label>
            );
          })}
        </RadioGroup>
        {result ? (
          <div
            role="status"
            data-testid="closed-feedback"
            className={cn(
              "flex gap-3 rounded-(--radius-surface) p-4",
              result.correct ? "bg-success-soft" : "bg-destructive-soft",
            )}
          >
            <span
              className={cn(
                "grid size-6 flex-none place-items-center rounded-full [--icon-size:14px]",
                result.correct ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground",
              )}
            >
              <Icon name={result.correct ? "check" : "x"} />
            </span>
            <p className="m-0">
              <b className={result.correct ? "text-success" : "text-destructive"}>
                {result.correct ? t("right") : t("notQuite")}
              </b>{" "}
              {result.rationale[lang]}
            </p>
          </div>
        ) : null}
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
