"use client";

import type { Localized } from "@pylab/curriculum";
import type { ReviewPrompt } from "@pylab/services";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { answerReviewAction } from "@/app/[locale]/app/(shell)/review/actions";
import { ClosedChoices, ClosedFeedback } from "@/components/lesson/closed-choices";
import type { Lang } from "@/components/lesson/types";
import { MilestoneToast } from "@/components/milestones/milestone-toast";
import { LinkButton } from "@/components/pylab/link-button";
import { SessionExpiredDialog } from "@/components/pylab/session-expired-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { renameTracebackFile } from "@/components/ui/traceback-parse";

const eyebrowClass = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

type Result = { correct: boolean; answer: number; rationale: Localized; remember: Localized };

/**
 * The review run (board C6): one card at a time, pick an option, Check, then the reason and the lesson's "remember"
 * line. The server grades the answer from the key it keeps and the time it took, and schedules the card again; the
 * learner never rates themselves. At the end, how many were remembered and the way on: plain, no celebration.
 */
export function ReviewRun({
  cards: initialCards,
  lang,
  continueHref,
  continueLabel,
}: {
  cards: readonly ReviewPrompt[];
  lang: Lang;
  continueHref: string;
  continueLabel: string;
}) {
  const t = useTranslations("Review");
  const tLesson = useTranslations("Lesson");
  // The run is fixed when the page opens: if the page's data were refreshed (the cards answered are no longer due),
  // the run must not shrink under the learner.
  const [cards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<"failed" | "refused" | null>(null);
  const [sessionLost, setSessionLost] = useState(false);
  const [remembered, setRemembered] = useState(0);
  const [toastKeys, setToastKeys] = useState<readonly string[]>([]);
  const shownAt = useRef(0);
  const card = cards[index];

  // The answer time counts from the moment the card is on screen.
  useEffect(() => {
    if (card) shownAt.current = performance.now();
  }, [card]);

  const total = cards.length;
  const finished = index >= total;
  const position = Math.min(index + 1, total);

  const check = async () => {
    if (!card || choice === null) return;
    setChecking(true);
    setProblem(null);
    const response = await answerReviewAction(
      card.lessonId,
      card.item.id,
      Number(choice),
      Math.max(0, Math.round(performance.now() - shownAt.current)),
    );
    setChecking(false);
    if (!response.ok) {
      if (response.error === "session") setSessionLost(true);
      else setProblem(response.error);
      return;
    }
    setResult(response.value);
    if (response.value.correct) setRemembered((count) => count + 1);
    if (response.value.newMilestones.length) setToastKeys((keys) => [...keys, ...response.value.newMilestones]);
  };

  const next = () => {
    setIndex((current) => current + 1);
    setChoice(null);
    setResult(null);
    setProblem(null);
  };

  return (
    <main className="mx-auto flex max-w-[640px] flex-col gap-4 px-(--page-gutter) py-10">
      <MilestoneToast keys={toastKeys} onDone={(shown) => setToastKeys((keys) => keys.slice(shown))} />
      <SessionExpiredDialog open={sessionLost} onSignedIn={() => setSessionLost(false)} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="m-0 font-heading text-heading">{t("title")}</h1>
        {finished ? null : (
          <div className="flex items-center gap-3">
            <span className="text-sm tabular-nums text-muted-foreground" data-testid="review-position">
              {t("position", { position, total })}
            </span>
            <Progress
              value={((index + (result ? 1 : 0)) / total) * 100}
              aria-label={t("progress")}
              className="w-30 [--progress-thickness:5px]"
            />
          </div>
        )}
      </div>

      {finished ? (
        <Card data-testid="review-done">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon name="check" />
              </EmptyMedia>
              {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
              <EmptyTitle render={<h2 />}>{t("doneTitle")}</EmptyTitle>
              <EmptyDescription>{t("doneBody", { remembered, total })}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <LinkButton href={continueHref} variant="brand" data-testid="review-continue">
                {continueLabel}
              </LinkButton>
            </EmptyContent>
          </Empty>
        </Card>
      ) : card ? (
        <Card className="gap-4" data-testid="review-card">
          <p className={eyebrowClass}>{t("eyebrow", { position, total, lesson: card.lessonTitle[lang] })}</p>
          <h2 className="m-0 font-heading text-heading-sm">{card.item.prompt[lang]}</h2>
          {card.item.code ? (
            <CodeBlock>
              <CodeBlockContent>
                {renameTracebackFile(card.item.code, "main.py", tLesson("exerciseFile"))}
              </CodeBlockContent>
            </CodeBlock>
          ) : null}
          <ClosedChoices item={card.item} lang={lang} choice={choice} onChoice={setChoice} result={result} />
          {result ? (
            <ClosedFeedback correct={result.correct} rationale={result.rationale[lang]}>
              <p className="m-0 text-sm text-muted-foreground" data-testid="review-remember">
                <b className="font-label text-foreground">{t("remember")}</b> {result.remember[lang]}
              </p>
            </ClosedFeedback>
          ) : null}
          {problem ? (
            <p className="m-0 text-sm text-destructive" role="alert">
              {problem === "refused" ? t("refused") : t("failed")}
            </p>
          ) : null}
          {result || problem === "refused" ? (
            <Button variant="brand" className="w-full" onClick={next} data-testid="review-next">
              {index + 1 < total ? t("next") : t("finish")}
            </Button>
          ) : (
            <Button
              variant="brand"
              className="w-full"
              onClick={check}
              disabled={choice === null}
              pending={checking}
              data-testid="review-check"
            >
              {t("check")}
            </Button>
          )}
        </Card>
      ) : null}

      {finished ? null : <p className="m-0 text-center text-sm text-muted-foreground">{t("footnote")}</p>}
    </main>
  );
}
