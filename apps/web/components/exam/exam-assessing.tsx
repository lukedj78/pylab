"use client";

import type { ExamAssessment } from "@pylab/services";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { type AssessmentPoll, examAssessmentAction, retryAssessmentAction } from "@/app/[locale]/app/exam/actions";
import { PylabMark } from "@/components/app/pylab-mark";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { type ExamTrack, examBase } from "@/lib/exam-paths";

type State = ExamAssessment["state"];

const eyebrowClass = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/** How often the page asks where the assessment stands. */
const POLL_MS = 3_000;
/** A start of the assessment from this page is not repeated sooner than this (the services hold a lease anyway). */
const START_GAP_MS = 20_000;

/**
 * E2 after the final project's hand-in (#166, boards "Assessment in progress" and "The review is not answering"): the
 * steps done (the code handed in, the hidden tests) and the review under way, never a verdict before it is decided.
 * The page asks every few seconds where it stands; once decided, it goes to the result (E3 or E4). When nobody is
 * asking the assessor (the start at the hand-in did not run), it starts it; when the last try got no answer, it says
 * so and tries again by itself at the time the server gives, or at once on "Try again now". A review stuck twice waits
 * for a person (I1), and the page says that too.
 */
export function ExamAssessing({ assessment, track = "python" }: { assessment: ExamAssessment; track?: ExamTrack }) {
  const t = useTranslations("ExamAssessment");
  const format = useFormatter();
  const router = useRouter();
  const [state, setState] = useState<State>(assessment.state);
  const [retryAt, setRetryAt] = useState<number | null>(assessment.retryAt ? assessment.retryAt.getTime() : null);
  const [now, setNow] = useState<number | null>(null);
  const lastStart = useRef(0);

  const start = useCallback(
    async (force = false) => {
      if (!force && Date.now() - lastStart.current < START_GAP_MS) return;
      lastStart.current = Date.now();
      setState("running");
      try {
        await retryAssessmentAction(track);
      } catch {
        // The next poll says where it stands.
      }
    },
    [track],
  );

  useEffect(() => {
    let alive = true;
    const apply = (poll: AssessmentPoll) => {
      if (!alive || !poll.ok) return;
      if (poll.state === "decided") {
        router.replace(`${examBase(track)}/result`);
        router.refresh();
        return;
      }
      setState(poll.state);
      setRetryAt(poll.retryAt ? new Date(poll.retryAt).getTime() : null);
    };
    // One question at a time: the next one is planned once the answer is in, so slow answers never pile up.
    let timer = 0;
    const tick = async () => {
      setNow(Date.now());
      try {
        apply(await examAssessmentAction(track));
      } catch {
        // Offline for a moment: the next tick asks again.
      }
      if (alive) timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, POLL_MS);
    setNow(Date.now());
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [router, track]);

  // Nobody is asking: start it. Not answered: start it again once the retry time comes.
  useEffect(() => {
    if (state === "idle") void start();
    if (state === "unanswered" && retryAt !== null && now !== null && now >= retryAt) void start();
  }, [state, retryAt, now, start]);

  const seconds = retryAt === null || now === null ? 30 : Math.max(0, Math.ceil((retryAt - now) / 1000));
  const unanswered = state === "unanswered";
  const stuck = state === "stuck";

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-20 border-b border-halo bg-background">
        <div className="flex h-14 items-center gap-6 px-6 max-md:gap-3 max-md:px-4">
          <span className="max-md:hidden">
            <PylabMark />
          </span>
          <p className="m-0 min-w-0 flex-1 truncate font-label text-sm">{t("header", { band: assessment.band })}</p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[600px] flex-col gap-5 px-(--page-gutter) py-12 max-md:py-8">
        <p className={eyebrowClass}>{t("eyebrow", { band: assessment.band })}</p>
        <h1 className="m-0 font-heading text-heading-lg" data-testid="exam-assessing-title" aria-live="polite">
          {stuck ? t("stuckTitle") : unanswered ? t("unansweredTitle") : t("runningTitle")}
        </h1>
        <p className="m-0 text-body text-muted-foreground">
          {stuck ? t("stuckLead") : unanswered ? t("unansweredLead", { seconds }) : t("runningLead")}
        </p>

        <Card size="sm">
          <ul className="m-0 flex list-none flex-col p-0" data-testid="exam-assessing-steps">
            <Step mark="done" label={t("handedIn")}>
              {format.dateTime(assessment.handedInAt, { hour: "2-digit", minute: "2-digit" })}
            </Step>
            <Step mark="done" label={t("tests")}>
              {assessment.tests ? t("testsCount", assessment.tests) : null}
            </Step>
            <Step mark={stuck || unanswered ? "problem" : "running"} label={t("review")}>
              {stuck ? t("waiting") : unanswered ? t("noAnswer") : null}
            </Step>
          </ul>
        </Card>

        {unanswered || stuck ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {unanswered ? (
              <Button variant="brand" onClick={() => void start(true)} data-testid="exam-assessing-retry">
                {t("retryNow")}
              </Button>
            ) : null}
            <span className="text-sm text-muted-foreground">{t("canClose")}</span>
          </div>
        ) : null}
      </main>
    </div>
  );
}

/** One step of the assessment: done (✓), under way (a skeleton), or not answering (!). */
function Step({
  mark,
  label,
  children,
}: {
  mark: "done" | "running" | "problem";
  label: string;
  children?: React.ReactNode;
}) {
  const t = useTranslations("ExamAssessment");
  return (
    <li className="flex items-center gap-3 border-t border-halo py-3 first:border-t-0" data-state={mark}>
      <span
        aria-hidden
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-sm",
          mark === "done" && "bg-success-soft text-(--success)",
          mark === "problem" && "bg-warning-soft",
          mark === "running" && "bg-page",
        )}
      >
        {mark === "done" ? "✓" : mark === "problem" ? "!" : ""}
      </span>
      <span className="min-w-0 flex-1">{label}</span>
      {mark === "running" ? (
        <>
          <Skeleton shape="line" className="w-24" />
          <span className="sr-only">{t("inProgress")}</span>
        </>
      ) : (
        <span className="font-mono text-sm text-muted-foreground">{children}</span>
      )}
    </li>
  );
}
