"use client";

import type { ModuleDone } from "@pylab/services";
import { useTranslations } from "next-intl";
import { MILESTONE_ICON } from "@/components/milestones/milestone-icon";
import { milestoneParts } from "@/components/milestones/milestone-text";
import { TrailView } from "@/components/today/trail-view";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { Lang } from "./types";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * The end of a module (board G4), in place of the end of a lesson: the module at a glance, what the learner can do now
 * in the curriculum's own words, the milestone it earned, the trail with the next module, and one primary action.
 * Nothing is generated and nothing is asked: the numbers are counted, the words are the curriculum's.
 */
export function ModuleDoneScreen({
  done,
  milestones,
  lang,
}: {
  done: ModuleDone;
  /** The milestones this last step earned: all are shown here instead of as a toast. */
  milestones: readonly string[];
  lang: Lang;
}) {
  const t = useTranslations("Lesson");
  const m = useTranslations("Milestones");
  const today = useTranslations("Today");
  const earned = milestones.map((key) => milestoneParts(key));
  const { from, to } = bandsOf(done.path);
  const current = done.trail.find((entry) => entry.status === "current");
  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-5 p-6 py-10 max-md:p-4 max-md:py-6">
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-full bg-(--success-soft) text-success [--icon-size:26px]"
        >
          <Icon name="check" />
        </span>
        <div className="min-w-0" role="status" aria-live="polite">
          <p className={eyebrow}>{t("moduleDone.eyebrow")}</p>
          <h1 className="m-0 font-heading text-heading-lg" data-testid="module-done-title">
            {t("moduleDone.title", { module: done.module.title[lang] })}
          </h1>
        </div>
      </div>

      <Card size="sm" className="gap-4">
        <p className={eyebrow}>{t("moduleDone.glance")}</p>
        <ol aria-label={t("moduleDone.glanceLabel")} className="m-0 flex list-none gap-2 p-0 max-md:flex-wrap">
          {done.steps.map((step, index) => (
            <li key={step.id} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-(--radius-sm) bg-success text-success-foreground [--icon-size:18px]"
              >
                <Icon name="check" />
              </span>
              <span className="font-mono text-caption text-muted-foreground">
                {step.project ? t("moduleDone.project") : index + 1}
                <span className="sr-only">
                  {" · "}
                  {step.project ? t("moduleDone.miniProject") : t("moduleDone.step", { position: index + 1 })}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <dl className="m-0 flex flex-wrap gap-x-9 gap-y-3">
          {[
            { value: `${done.lessons}/${done.lessons}`, label: t("moduleDone.lessons", { count: done.lessons }) },
            { value: String(done.exercises), label: t("moduleDone.exercises") },
            { value: "1", label: t("moduleDone.miniProject") },
            { value: String(done.minutes), label: t("moduleDone.minutes") },
            { value: String(done.helpsUsed), label: t("moduleDone.helps", { count: done.helpsUsed }) },
          ].map((stat) => (
            <div key={stat.label} className="flex flex-col gap-0.5">
              <dd className="m-0 font-heading text-heading">{stat.value}</dd>
              <dt className="text-sm text-muted-foreground">{stat.label}</dt>
            </div>
          ))}
        </dl>
      </Card>

      {done.canDo.length > 0 ? (
        <Card size="sm" className="gap-3">
          <p className={eyebrow}>{t("moduleDone.canDo")}</p>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0" data-testid="module-can-do">
            {done.canDo.map((entry) => (
              <li key={entry.en} className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success text-success-foreground [--icon-size:12px]"
                >
                  <Icon name="check" />
                </span>
                <span>{entry[lang]}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {earned.map((entry, index) => (
        <div
          key={`${entry.id}-${entry.band ?? ""}`}
          className="flex items-center gap-4 rounded-(--radius-surface) bg-(--success-soft) px-5 py-4"
          data-testid="module-milestone"
        >
          <span aria-hidden className="grid size-10 shrink-0 place-items-center text-success [--icon-size:24px]">
            <Icon name={MILESTONE_ICON[entry.id] ?? "check"} />
          </span>
          <div className="min-w-0">
            {index === 0 ? (
              <p className="m-0 font-mono text-caption text-success uppercase tracking-[0.18em]">
                {t("moduleDone.newMilestone")}
              </p>
            ) : null}
            <p className="m-0 font-label">{m(`names.${entry.id}` as "names.first-run", { band: entry.band ?? "" })}</p>
            <p className="m-0 text-sm text-muted-foreground">
              {m(`howTo.${entry.id}` as "howTo.first-run", { band: entry.band ?? "" })}
            </p>
          </div>
        </div>
      ))}

      <TrailView
        modules={done.trail.map((entry) => ({
          id: entry.id,
          title: entry.title[lang],
          status: entry.status,
          fill: entry.fill,
        }))}
        lesson={null}
        labels={{
          eyebrow: t("moduleDone.path", { band: from }),
          summary: t("moduleDone.pathSummary", {
            done: done.trail.filter((entry) => entry.status === "done").length,
            total: done.trail.length,
            target: to,
          }),
          list: today("trailLabel"),
          exam: today("exam"),
          examSr: today("examEyebrow", { band: to }),
          lesson: (position, of) => today("trailLesson", { position, of }),
          status: (status) => today(`moduleStatus.${status}`),
        }}
      />
      <p className="m-0 text-muted-foreground">
        {done.next && current
          ? t.rich("moduleDone.nextModule", {
              title: done.next.title[lang],
              lessons: done.next.lessons,
              b: (chunks) => <b className="text-foreground">{chunks}</b>,
            })
          : t("moduleDone.lastModule")}
      </p>

      <div className="flex flex-wrap gap-3">
        {done.next ? (
          <Link
            href={`/app/lesson/${done.next.firstStep}`}
            className={cn(buttonClass({ variant: "brand", size: "lg" }), "flex-1 justify-center no-underline")}
            data-testid="start-next-module"
          >
            {t("moduleDone.start", { title: done.next.title[lang] })}
          </Link>
        ) : null}
        <Link
          href="/app"
          className={cn(
            buttonClass({ variant: done.next ? "secondary" : "brand", size: "lg" }),
            "flex-1 justify-center no-underline",
          )}
          data-testid="back-to-today"
        >
          {done.next ? t("moduleDone.enough") : t("moduleDone.backToToday")}
        </Link>
      </div>
    </main>
  );
}

/** The two bands of a path id such as `P1_P2`. */
function bandsOf(path: string): { from: string; to: string } {
  const [from = "", to = ""] = path.split("_");
  return { from, to };
}
