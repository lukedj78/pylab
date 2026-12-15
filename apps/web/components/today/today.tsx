import type { Band } from "@pylab/contracts";
import { isProject, lessonPages, type ModuleMap, type PathMap, type StepPlace } from "@pylab/paths";
import type { TrainingSession, WeekProgress, WeekSummary } from "@pylab/progress-policy";
import type { ExamCard as ExamCardState, MilestoneView } from "@pylab/services";
import { getFormatter, getTranslations } from "next-intl/server";
import { MILESTONE_ICON } from "@/components/milestones/milestone-icon";
import { milestoneParts } from "@/components/milestones/milestone-text";
import { LinkButton } from "@/components/pylab/link-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { MilestoneStamp } from "@/components/ui/milestone-stamp";
import { Progress } from "@/components/ui/progress";
import { Trail } from "@/components/ui/trail";
import { WeekHistory } from "@/components/ui/week-history";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { StartEmptyActions } from "./start-empty-actions";

type Lang = "en" | "it";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * The level as a trail (Level Trail, board G1): see `Trail`. The words come from the Today namespace.
 */
export async function LevelTrail({
  map,
  band,
  target,
  lang,
  examDone = false,
}: {
  map: PathMap;
  band: Band;
  target: Band;
  lang: Lang;
  /** The exam of this band is already passed. */
  examDone?: boolean;
}) {
  const t = await getTranslations("Today");
  const current = map.current;
  return (
    <Trail
      modules={map.modules.map((entry) => ({
        id: entry.module.id,
        title: entry.module.title[lang],
        status: entry.status,
        fill: entry.status === "done" ? 100 : entry.status === "current" ? (entry.done / entry.steps.length) * 100 : 0,
      }))}
      // The module's closing project is not a lesson: it counts as the last one.
      examDone={examDone}
      lesson={current ? { position: Math.min(current.position, current.of - 1), of: current.of - 1 } : null}
      labels={{
        eyebrow: t("pathEyebrow", { band }),
        summary: t("trailSummary", {
          done: map.modules.filter((entry) => entry.status === "done").length,
          total: map.modules.length,
          band: target,
        }),
        list: t("trailLabel"),
        exam: t("exam"),
        examSr: t("examEyebrow", { band: target }),
        lesson: (position, of) => t("trailLesson", { position, of }),
        status: (status) => t(`moduleStatus.${status}`),
      }}
    />
  );
}

/** The one primary action: continue (or start) today's lesson. */
export async function ContinueCard({
  lang,
  place,
  started,
  resumeStep,
  reviewCards,
}: {
  lang: Lang;
  place: StepPlace;
  started: boolean;
  resumeStep: number;
  reviewCards: number;
}) {
  const t = await getTranslations("Today");
  const step = place.step;
  const pages = lessonPages(step);
  const exercises = pages.filter((page) => page.kind === "item" && page.phase === "practice").length;
  const checks = pages.filter((page) => page.kind === "item" && page.phase === "check").length;
  const summary = isProject(step) ? step.brief[lang] : step.discover.text[lang];
  return (
    <Card className="gap-4 p-8 max-md:p-5">
      <p className={eyebrow}>
        {isProject(step)
          ? t("projectEyebrow", { module: place.module.title[lang] })
          : // The module's closing project is not a lesson: "1 of 5", not "1 of 6".
            t("lessonEyebrow", { position: place.position, of: place.of - 1, module: place.module.title[lang] })}
      </p>
      <h2 className="m-0 font-heading text-heading-lg">{step.title[lang]}</h2>
      <p className="m-0 line-clamp-2 max-w-prose text-muted-foreground">{summary}</p>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0" data-testid="lesson-meta">
        {isProject(step) ? (
          <li>
            <Badge variant="tint" size="lg">
              <Icon name="book-open" />
              {t("project")}
            </Badge>
          </li>
        ) : (
          <>
            <li>
              <Badge variant="tint" size="lg">
                <Icon name="book-open" />
                {t("concept")}
              </Badge>
            </li>
            <li>
              <Badge variant="tint" size="lg">
                <Icon name="pencil" />
                {t("exercises", { count: exercises })}
              </Badge>
            </li>
            <li>
              <Badge variant="tint" size="lg">
                <Icon name="circle-check" />
                {t("checks", { count: checks })}
              </Badge>
            </li>
          </>
        )}
        <li>
          <Badge variant="outline" size="lg">
            <Icon name="clock" />
            {t("minutes", { minutes: step.minutes })}
          </Badge>
        </li>
      </ul>
      <div className="flex flex-wrap items-center gap-4">
        {/* The 2-minute review opens the session (PRD): with cards due, the way to the lesson goes through it. */}
        <LinkButton
          href={reviewCards > 0 ? "/app/review" : `/app/lesson/${step.id}`}
          variant="brand"
          size="lg"
          className="no-underline"
          data-testid="continue-lesson"
        >
          {started && resumeStep > 0 ? t("continue") : t("start")}
        </LinkButton>
        {reviewCards > 0 ? (
          <span className="text-sm text-muted-foreground">{t("reviewFirst", { count: reviewCards })}</span>
        ) : null}
      </div>
    </Card>
  );
}

/**
 * Every step of the level is done: the exam card (US-13), open, under way, or with the date a new attempt opens after a
 * miss. Its rule is @pylab/progress-policy's readiness; the Path page shows the same card (#28).
 */
export async function ExamCard({
  card,
  next = null,
  lang = "en",
}: {
  card: Exclude<ExamCardState, { kind: "none" | "passed" | "locked" }>;
  /** After a miss: the next session on the objectives missed, which becomes the primary action. */
  next?: TrainingSession | null;
  lang?: Lang;
}) {
  const t = await getTranslations("Today");
  const format = await getFormatter();
  return (
    <Card className="gap-3 p-8 max-md:p-5" data-testid="today-exam-card" data-state={card.kind}>
      <p className={eyebrow}>{t("examEyebrow", { band: card.band })}</p>
      <h2 className="m-0 font-heading text-heading-lg">
        {card.kind === "retry"
          ? t("examRetryTitle")
          : card.kind === "in_progress"
            ? t("examInProgressTitle")
            : card.kind === "soon"
              ? t("examSoonTitle", { band: card.band })
              : t("examTitle")}
      </h2>
      <p className="m-0 text-muted-foreground">
        {card.kind === "retry"
          ? t("examRetry", {
              date: format.dateTime(card.opensOn, { day: "numeric", month: "long" }),
              sessions: card.sessionsMissing,
            })
          : card.kind === "soon"
            ? t("examSoonText")
            : t("examSoon")}
      </p>
      {card.kind === "ready" || card.kind === "in_progress" ? (
        <LinkButton href="/app/exam" variant="brand" className="w-fit" data-testid="today-exam">
          {card.kind === "in_progress" ? t("examResume") : t("examOpen")}
        </LinkButton>
      ) : card.kind === "retry" ? (
        <div className="flex flex-wrap items-center gap-4">
          {next ? (
            <LinkButton href={`/app/lesson/${next.step.id}`} variant="brand" data-testid="today-training">
              {t("trainingNext", { number: next.number, lesson: next.step.title[lang] })}
            </LinkButton>
          ) : null}
          <Link href="/app/exam/result" className="text-sm text-(--link)" data-testid="today-exam-result">
            {t("examResult")}
          </Link>
        </div>
      ) : null}
    </Card>
  );
}

/** The exam of this band is passed: the level earned, and the next path on its way (the lessons of the next band are not written yet). */
export async function ExamPassedCard({
  band,
  earned,
  completed = false,
}: {
  band: Band;
  earned: Band;
  /** The top band's exam: the scale is complete, there is no next path to wait for. */
  completed?: boolean;
}) {
  const t = await getTranslations("Today");
  const tBands = await getTranslations("PlacementResult.bands");
  return (
    <Card className="gap-3 p-8 max-md:p-5" data-testid="today-exam-passed">
      <p className={eyebrow}>{t("examEyebrow", { band })}</p>
      <div>
        <Badge variant="success" data-testid="today-earned-band">
          {earned} · {tBands(earned)}
        </Badge>
      </div>
      <h2 className="m-0 font-heading text-heading-lg">
        {t(completed ? "examCompletedTitle" : "examPassedTitle", { band: earned })}
      </h2>
      <p className="m-0 text-muted-foreground">{t(completed ? "examCompletedText" : "examPassedText")}</p>
    </Card>
  );
}

/** This week: one square per day, the goal and the streak weeks. Nothing else (PRD: light gamification). */
export async function WeekCard({
  week,
  history,
  streak,
  lang,
}: {
  week: WeekProgress;
  history: readonly WeekSummary[];
  streak: number;
  lang: Lang;
}) {
  const t = await getTranslations("Today");
  const format = new Intl.DateTimeFormat(lang === "it" ? "it-IT" : "en-GB", { weekday: "narrow", timeZone: "UTC" });
  const long = new Intl.DateTimeFormat(lang === "it" ? "it-IT" : "en-GB", { weekday: "long", timeZone: "UTC" });
  const short = new Intl.DateTimeFormat(lang === "it" ? "it-IT" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return (
    <Card size="sm" className="gap-3">
      <p className={eyebrow}>{t("week")}</p>
      <ol className="m-0 grid list-none grid-cols-7 gap-2 p-0">
        {week.days.map((day) => {
          const date = new Date(`${day.day}T12:00:00Z`);
          return (
            <li key={day.day} className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  "size-7 rounded-(--radius-day,6px)",
                  day.practised ? "bg-success" : day.future ? "bg-track opacity-50" : "bg-track",
                  day.today && !day.practised && "border-2 border-brand bg-background",
                )}
              >
                <span className="sr-only">
                  {long.format(date)}: {day.practised ? t("dayDone") : day.today ? t("dayToday") : t("dayNot")}
                </span>
              </span>
              <span aria-hidden className="font-mono text-[10px] text-muted-foreground uppercase">
                {format.format(date)}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="m-0 text-sm text-muted-foreground">
        {t("weekSummary", { done: week.practisedDays, goal: week.goalDays })}
        {streak > 0 ? ` · ${t("streak", { count: streak })}` : null}
      </p>
      <div className="flex flex-col gap-2 border-t border-halo pt-3">
        <p className={eyebrow}>{t("weekHistoryTitle")}</p>
        <WeekHistory
          weeks={history.map((entry) => ({
            key: entry.start,
            state: entry.state,
            label: `${t("weekHistoryWeek", {
              date: short.format(new Date(`${entry.start}T12:00:00Z`)),
              days: entry.practisedDays,
            })} · ${t(`weekState.${entry.state}`)}`,
          }))}
        />
      </div>
    </Card>
  );
}

/**
 * The latest milestone and the closest one to earning (Milestones card, board G1). Nothing is locked and nothing is
 * taken away: the card only says what happened and what is near.
 */
export async function MilestonesCard({ milestones, lang }: { milestones: readonly MilestoneView[]; lang: Lang }) {
  const t = await getTranslations("Today");
  const m = await getTranslations("Milestones");
  const earned = milestones.filter((entry) => entry.state === "earned");
  const last = [...earned].sort((a, b) => (b.earnedAt?.getTime() ?? 0) - (a.earnedAt?.getTime() ?? 0))[0];
  const next = milestones
    .filter((entry) => entry.state === "progress" && entry.progress)
    .sort(
      (a, b) =>
        (b.progress ? b.progress.done / b.progress.total : 0) - (a.progress ? a.progress.done / a.progress.total : 0),
    )[0];
  const date = new Intl.DateTimeFormat(lang === "it" ? "it-IT" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Rome",
  });
  const name = (key: string) => {
    const { id, band } = milestoneParts(key);
    return m(`names.${id}` as "names.first-run", { band: band ?? "" });
  };
  return (
    <Card size="sm" className="gap-3">
      <p className={eyebrow}>{t("milestonesTitle", { earned: earned.length, total: milestones.length })}</p>
      {last ? (
        <MilestoneStamp
          size="sm"
          icon={MILESTONE_ICON[last.id] ?? "check"}
          title={name(last.key)}
          state="earned"
          date={
            last.earnedAt ? `${last.isNew ? `${t("milestonesNew")} · ` : ""}${date.format(last.earnedAt)}` : undefined
          }
        />
      ) : (
        <p className="m-0 text-muted-foreground">{t("milestonesFirst")}</p>
      )}
      {next?.progress ? (
        <div className="flex flex-col gap-1.5 border-t border-halo pt-3">
          <p className="m-0 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">
              {t("milestonesNext")} <b>{name(next.key)}</b>
            </span>
            <span className="font-mono text-caption text-muted-foreground">
              {next.progress.done}/{next.progress.total}
            </span>
          </p>
          <Progress
            value={(next.progress.done / next.progress.total) * 100}
            aria-label={name(next.key)}
            className="[--progress-thickness:6px] [--tint-fill:var(--muted-foreground)]"
          />
        </div>
      ) : null}
      <Link href="/app/milestones" className="text-sm text-(--link)">
        {t("milestonesAll")}
      </Link>
    </Card>
  );
}

export async function LastResultCard({
  lessonId,
  title,
  firstTry,
  total,
}: {
  lessonId: string;
  title: string;
  firstTry: number;
  total: number;
}) {
  const t = await getTranslations("Today");
  return (
    <Card size="sm" className="gap-3">
      <p className={eyebrow}>{t("lastResult")}</p>
      <p className="m-0">{t.rich("lastResultLine", { title, firstTry, total, b: (chunks) => <b>{chunks}</b> })}</p>
      <Link href={`/app/lesson/${lessonId}`} className="text-sm text-(--link)">
        {t("reviewLesson")}
      </Link>
    </Card>
  );
}

/** The current module's lessons: done, today's and the next ones, in a 340px column (DESIGN.md layout). */
export async function ModuleMapCard({ module: entry, lang }: { module: ModuleMap; lang: Lang }) {
  const t = await getTranslations("Today");
  return (
    <Card size="sm" className="h-fit gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 font-heading text-base">{t("moduleTitle", { module: entry.module.title[lang] })}</h2>
        <span className="font-mono text-caption text-muted-foreground">
          {entry.done}/{entry.steps.length}
        </span>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {entry.steps.map(({ step, status }) => (
          <li
            key={step.id}
            aria-current={status === "current" ? "step" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-(--radius-sm) px-2.5 py-2 text-sm",
              status === "current" && "bg-selected font-label",
              status === "upcoming" && "text-muted-foreground",
            )}
          >
            {status === "done" ? (
              <span className="grid size-5 place-items-center rounded-full bg-success text-success-foreground [--icon-size:12px]">
                <Icon name="check" />
              </span>
            ) : isProject(step) ? (
              <span className="size-5 rounded-(--radius-check) border border-halo" />
            ) : (
              <span
                className={cn(
                  "size-5 rounded-full border",
                  status === "current" ? "border-2 border-brand" : "border-halo",
                )}
              />
            )}
            <span className="min-w-0 flex-1">
              {status === "done" ? (
                <Link href={`/app/lesson/${step.id}`} className="text-foreground no-underline hover:underline">
                  {step.title[lang]}
                </Link>
              ) : (
                step.title[lang]
              )}
              <span className="sr-only"> · {t(`stepStatus.${status}`)}</span>
            </span>
            {status === "current" ? (
              <span className="font-mono text-caption text-(--link)">{t("todayTag")}</span>
            ) : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** First access (C1-empty): find where to start. The placement test arrives in Sprint 3; until then, start from P1. */
export async function StartEmpty({ hasResult = false }: { hasResult?: boolean }) {
  const t = await getTranslations("Today");
  return (
    <Card className="items-center gap-4 border-dashed px-8 py-12 text-center">
      <span
        aria-hidden
        className="grid size-14 place-items-center rounded-(--radius-sm) bg-page font-mono text-xl text-(--link)"
      >
        {">_"}
      </span>
      <h2 className="m-0 font-heading text-heading-sm">{t("emptyTitle")}</h2>
      <p className="m-0 max-w-md text-muted-foreground">{t("emptyText")}</p>
      <StartEmptyActions hasResult={hasResult} />
    </Card>
  );
}
