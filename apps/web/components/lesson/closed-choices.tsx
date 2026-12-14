"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/cn";
import type { ClosedClientItem, Lang } from "./types";

/**
 * The options of a closed item (multiple choice, predict the output) and, once checked, the right one and the learner's
 * wrong one marked. Shared by the lesson (ClosedItem) and the review (board C6).
 */
export function ClosedChoices({
  item,
  lang,
  choice,
  onChoice,
  result,
}: {
  item: ClosedClientItem;
  lang: Lang;
  choice: string | null;
  onChoice: (value: string) => void;
  /** After the check: whether the answer was right and which option is. */
  result: { correct: boolean; answer: number } | null;
}) {
  const options = item.options.map((option) => (typeof option === "string" ? option : option[lang]));
  return (
    <RadioGroup
      value={choice ?? ""}
      onValueChange={(value) => {
        if (!result && typeof value === "string") onChoice(value);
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
  );
}

/** "Right!" or "Not quite", then the reason; `children` adds a line under it (the review's "remember" line). */
export function ClosedFeedback({
  correct,
  rationale,
  children,
}: {
  correct: boolean;
  rationale: string;
  children?: ReactNode;
}) {
  const t = useTranslations("Lesson");
  return (
    <div
      role="status"
      data-testid="closed-feedback"
      className={cn("flex gap-3 rounded-(--radius-surface) p-4", correct ? "bg-success-soft" : "bg-destructive-soft")}
    >
      <span
        className={cn(
          "grid size-6 flex-none place-items-center rounded-full [--icon-size:14px]",
          correct ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground",
        )}
      >
        <Icon name={correct ? "check" : "x"} />
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="m-0">
          <b className={correct ? "text-success" : "text-destructive"}>{correct ? t("right") : t("notQuite")}</b>{" "}
          {rationale}
        </p>
        {children}
      </div>
    </div>
  );
}
