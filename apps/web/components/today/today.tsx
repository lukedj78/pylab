import type { Band } from "@pylab/contracts";
import { isProject, lessonPages, type ModuleMap, type PathMap, type StepPlace } from "@pylab/paths";
import type { WeekProgress, WeekSummary } from "@pylab/progress-policy";
import type { MilestoneView } from "@pylab/services";
import { getTranslations } from "next-intl/server";
import { MILESTONE_ICON } from "@/components/milestones/milestone-icon";
import { milestoneParts } from "@/components/milestones/milestone-text";
import { LinkButton } from "@/components/pylab/link-button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { StartEmptyActions } from "./start-empty-actions";

type Lang = "en" | "it";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * The level as a trail (Level Trail, board G1): a node per module, done in green with a tick, the current one ringed in
 * cyan with the line filled up to the lesson reached, the next ones in grey, and the exam as a dashed square at the
 * end. On a phone only the nodes show, with one line of caption for the module in progress.
 */
export async function LevelTrail({ map, band, target, lang }: { map: PathMap; band: Band; target: Band; lang: Lang }) {
  const t = await getTranslations("Today");
  const doneModules = map.modules.filter((entry) => entry.status === "done").length;
  const current = map.modules.find((entry) => entry.status === "current");
  const currentPlace = map.current;
  return (
    <Card size="sm" className="gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className={eyebrow}>{t("pathEyebrow", { band })}</p>
        <p className="m-0 text-sm text-muted-foreground">
          {t("trailSummary", { done: doneModules, total: map.modules.length, band: target })}
        </p>
      </div>
      <ol aria-label={t("trailLabel")} className="m-0 flex list-none items-start p-0">
        {map.modules.map((entry) => {
          const fill =
            entry.status === "done" ? 100 : entry.status === "current" ? (entry.done / entry.steps.length) * 100 : 0;
          return (
            <li key={entry.module.id} className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-center">
                <TrailNode status={entry.status} />
                <span aria-hidden className="mx-2 h-0.5 flex-1 overflow-hidden rounded-pill bg-track">
                  <span
                    className={cn("block h-full", entry.status === "done" ? "bg-success" : "bg-brand")}
                    style={{ width: `${fill}%` }}
                  />
                </span>
              </span>
              <span
                aria-hidden
                className={cn(
                  "truncate text-sm max-md:hidden",
                  entry.status === "current" ? "font-label text-foreground" : "text-muted-foreground",
                )}
              >
                {entry.module.title[lang]}
              </span>
              <span className="sr-only">
                {entry.module.title[lang]} · {t(`moduleStatus.${entry.status}`)}
              </span>
              {entry.status === "current" && currentPlace ? (
                <span className="font-mono text-caption text-(--link) max-md:hidden">
                  {t("trailLesson", {
                    position: Math.min(currentPlace.position, currentPlace.of - 1),
                    of: currentPlace.of - 1,
                  })}
                </span>
              ) : null}
            </li>
          );
        })}
        <li className="flex flex-col gap-1.5">
          <span
            aria-hidden
            className="grid size-6 place-items-center rounded-(--radius-check) border border-dashed border-halo text-muted-foreground [--icon-size:14px]"
          >
            <Icon name="graduation-cap" />
          </span>
          <span aria-hidden className="text-sm text-muted-foreground max-md:hidden">
            {t("exam")}
          </span>
          <span className="sr-only">{t("examEyebrow", { band: target })}</span>
        </li>
      </ol>
      {current ? (
        <p className="m-0 hidden truncate text-sm max-md:block">
          <span className="font-label">{current.module.title[lang]}</span>
          {currentPlace ? (
            <span className="text-muted-foreground">
              {" · "}
              {t("trailLesson", {
                position: Math.min(currentPlace.position, currentPlace.of - 1),
                of: currentPlace.of - 1,
              })}
            </span>
          ) : null}
        </p>
      ) : null}
    </Card>
  );
}

function TrailNode({ status }: { status: "done" | "current" | "upcoming" }) {
  if (status === "done") {
    return (
      <span
        aria-hidden
        className="grid size-6 shrink-0 place-items-center rounded-full bg-success text-success-foreground [--icon-size:14px]"
      >
        <Icon name="check" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn("size-6 shrink-0 rounded-full border-2", status === "current" ? "border-brand" : "border-halo")}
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
      <p className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
        {isProject(step) ? (
          <span>{t("project")}</span>
        ) : (
          <>
            <span>{t("concept")}</span>
            <span>{t("exercises", { count: exercises })}</span>
            <span>{t("checks", { count: checks })}</span>
          </>
        )}
        <span>{t("minutes", { minutes: step.minutes })}</span>
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <LinkButton
          href={`/app/lesson/${step.id}`}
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

/** Every step of the level is done: the exam comes next, on E1 (its states on the path arrive with #28). */
export async function ExamCard({ band }: { band: Band }) {
  const t = await getTranslations("Today");
  return (
    <Card className="gap-3 p-8 max-md:p-5">
      <p className={eyebrow}>{t("examEyebrow", { band })}</p>
      <h2 className="m-0 font-heading text-heading-lg">{t("examTitle")}</h2>
      <p className="m-0 text-muted-foreground">{t("examSoon")}</p>
      <LinkButton href="/app/exam" variant="brand" className="w-fit" data-testid="today-exam">
        {t("examOpen")}
      </LinkButton>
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
        <ol className="m-0 flex list-none gap-1.5 p-0">
          {history.map((entry) => (
            <li key={entry.start} className="inline-flex">
              <span
                className={cn(
                  "size-3.5 rounded-(--radius-day,4px)",
                  entry.state === "met" && "bg-success",
                  entry.state === "partial" && "border border-success bg-(--success-soft)",
                  entry.state === "none" && "bg-track",
                  entry.state === "current" && "border-2 border-brand bg-background",
                )}
              >
                <span className="sr-only">
                  {t("weekHistoryWeek", {
                    date: short.format(new Date(`${entry.start}T12:00:00Z`)),
                    days: entry.practisedDays,
                  })}
                  {" · "}
                  {t(`weekState.${entry.state}`)}
                </span>
              </span>
            </li>
          ))}
        </ol>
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
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-(--radius-sm) bg-(--success-soft) text-success [--icon-size:20px]">
            <Icon name={MILESTONE_ICON[last.id] ?? "check"} />
          </span>
          <div className="min-w-0">
            <p className="m-0 truncate font-label">{name(last.key)}</p>
            <p className="m-0 font-mono text-caption text-success uppercase">
              {last.isNew ? `${t("milestonesNew")} · ` : null}
              {last.earnedAt ? date.format(last.earnedAt) : null}
            </p>
          </div>
        </div>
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
            className="[--progress-thickness:6px]"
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
