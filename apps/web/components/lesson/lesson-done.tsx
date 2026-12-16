import type { LessonDone } from "@pylab/services";
import { getTranslations } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { Card } from "@/components/ui/card";
import { CodeDiff } from "@/components/ui/code-diff";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { examBase } from "@/lib/exam-paths";
import type { Lang } from "./types";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * The end of a lesson (board C5): the one thing to remember, today's mistake, where the module stands, and two ways
 * on: the next lesson or enough for today. Quiet by design: no confetti, no mascot, no sound; one primary action.
 */
export async function LessonDoneScreen({ done, lang }: { done: LessonDone; lang: Lang }) {
  const t = await getTranslations("LessonDone");
  const next = done.next;
  // After the last lesson before an exam: the level's exam, or on the AI track the AI exam (#20).
  const examNext = next.kind === "exam";
  const ai = done.track === "ai";
  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-5 p-6 py-10 max-md:p-4 max-md:py-6">
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-full bg-(--success-soft) text-success [--icon-size:26px]"
        >
          <Icon name="check" />
        </span>
        <div className="min-w-0">
          <p className={eyebrow}>{t("eyebrow", { number: done.lesson.position })}</p>
          <h1 className="m-0 font-heading text-heading" data-testid="lesson-done-title">
            {t("title", { title: done.lesson.title[lang] })}
          </h1>
        </div>
      </div>

      <dl className="m-0 flex flex-wrap gap-x-9 gap-y-3" data-testid="lesson-done-stats">
        {[
          { value: `${done.exercises.solved}/${done.exercises.total}`, label: t("exercises") },
          { value: String(done.helpsUsed), label: t("helps", { count: done.helpsUsed }) },
          { value: t("minutesValue", { minutes: done.minutes }), label: t("minutes") },
        ].map((stat) => (
          <div key={stat.label} className="flex flex-col gap-0.5">
            <dt className="order-2 text-sm text-muted-foreground">{stat.label}</dt>
            <dd className="m-0 font-heading text-heading">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <Card size="sm" className="gap-3" data-testid="lesson-done-remember">
        <p className={eyebrow}>{t("remember")}</p>
        <p className="m-0 text-lg">{done.remember[lang]}</p>
      </Card>

      {done.mistake ? (
        <Card size="sm" className="gap-3" data-testid="lesson-done-mistake">
          <p className={eyebrow}>{t("mistake")}</p>
          <CodeDiff
            before={done.mistake.before}
            after={done.mistake.after}
            beforeTitle={t("before")}
            afterTitle={t("after")}
            layout="unified"
            labels={{ removed: t("removed"), added: t("added") }}
          />
          {done.reviewInDays !== null ? (
            <p className="m-0 text-sm text-muted-foreground" data-testid="lesson-done-review-in">
              {t("reviewIn", { days: done.reviewInDays })}
            </p>
          ) : null}
        </Card>
      ) : null}

      <Card size="sm" className="tone-success gap-3" data-testid="lesson-done-module">
        <div className="flex items-baseline justify-between gap-4">
          <p className="m-0 font-label">{t("module", { title: done.module.title[lang] })}</p>
          <p className="m-0 font-mono text-caption text-muted-foreground">
            {done.moduleProgress.done}/{done.moduleProgress.of}
          </p>
        </div>
        <Progress value={(done.moduleProgress.done / done.moduleProgress.of) * 100} aria-label={t("moduleProgress")} />
        <p className="m-0 text-sm text-muted-foreground">
          {next.kind === "lesson" ? t("next", { title: next.place.step.title[lang] }) : null}
          {examNext ? t(ai ? "examNextAi" : "examNext") : null}
        </p>
      </Card>

      <p className="m-0 text-sm text-muted-foreground" data-testid="lesson-done-week">
        {t("week", { done: done.week.practisedDays, goal: done.week.goalDays })}
      </p>

      <div className="flex gap-3 max-md:flex-col">
        {next.kind === "lesson" ? (
          <LinkButton
            href={`/app/lesson/${next.place.step.id}`}
            variant="brand"
            size="lg"
            className="flex-1"
            data-testid="next-lesson"
          >
            {t("nextLesson")}
          </LinkButton>
        ) : examNext ? (
          <LinkButton
            href={examBase(ai ? "ai" : "python")}
            variant="brand"
            size="lg"
            className="flex-1"
            data-testid="next-lesson"
          >
            {t("startExam")}
          </LinkButton>
        ) : null}
        <LinkButton
          href="/app"
          variant={next.kind === "lesson" || examNext ? "outline" : "brand"}
          size="lg"
          className="flex-1"
          data-testid="back-to-today"
        >
          {t("enough")}
        </LinkButton>
      </div>
    </main>
  );
}
