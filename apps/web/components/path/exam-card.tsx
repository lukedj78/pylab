import type { ExamCard } from "@pylab/services";
import { getFormatter, getTranslations } from "next-intl/server";
import { StatusRing } from "@/components/path/status-ring";
import { LinkButton } from "@/components/pylab/link-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

type Translate = Awaited<ReturnType<typeof getTranslations<"Path">>>;
type Format = Awaited<ReturnType<typeof getFormatter>>;
export type ExamCardOpen = Exclude<ExamCard, { kind: "none" }>;

/** The exam card's ring and its line in words, shared by the card under the map and the exam row inside the level's card. */
export function examSummary(card: ExamCardOpen, t: Translate, format: Format) {
  const objectives =
    card.kind === "locked" ? card.readiness.objectives : card.kind === "ready" ? card.objectives : null;
  const ring =
    card.kind === "passed" ? "done" : card.kind === "ready" || card.kind === "in_progress" ? "current" : "upcoming";
  const detail =
    card.kind === "locked"
      ? t("examLocked", { count: card.readiness.modules.total })
      : card.kind === "ready"
        ? t("examReady")
        : card.kind === "in_progress"
          ? t("examInProgress")
          : card.kind === "retry"
            ? t("examRetry", {
                date: format.dateTime(card.opensOn, { day: "numeric", month: "long" }),
                sessions: card.sessionsMissing,
              })
            : card.kind === "passed"
              ? t(card.completed ? "examCompleted" : "examPassed", { band: card.earned })
              : t("examSoon", { band: card.band });
  return { objectives, ring, detail } as const;
}

/**
 * The exam at the end of the path (board D1, US-13): locked or open with how ready the learner is (the objectives
 * backed by server-verified results, PRD Decisions 6), open once every module is finished, under way, or the date a new
 * attempt opens after a miss. The rule is @pylab/progress-policy's `examReadiness`; the retry date is @pylab/exam's.
 */
export async function PathExamCard({ card }: { card: ExamCardOpen }) {
  const t = await getTranslations("Path");
  const format = await getFormatter();
  const { objectives, ring, detail } = examSummary(card, t, format);
  return (
    <Card size="sm" data-testid="path-exam" data-state={card.kind}>
      <div className="flex flex-wrap items-center gap-4">
        <StatusRing status={ring} square={ring !== "done"} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="m-0 font-heading text-base">{t("exam", { band: card.band })}</h2>
          <span className="text-sm text-muted-foreground" data-testid="path-exam-detail">
            {detail}
          </span>
        </div>
        {objectives ? (
          <span className="font-mono text-caption text-muted-foreground" data-testid="path-exam-readiness">
            {t("examObjectives", objectives)}
          </span>
        ) : null}
        {card.kind === "ready" || card.kind === "in_progress" ? (
          <LinkButton href="/app/exam" variant="brand" data-testid="path-exam-open">
            {card.kind === "ready" ? t("examOpen") : t("examResume")}
          </LinkButton>
        ) : card.kind === "retry" ? (
          <Link href="/app/exam/result" className="text-sm text-(--link)">
            {t("examResult")}
          </Link>
        ) : card.kind === "passed" ? (
          <Badge variant="success" shape="square" className="font-mono">
            {card.earned}
          </Badge>
        ) : null}
      </div>
    </Card>
  );
}
