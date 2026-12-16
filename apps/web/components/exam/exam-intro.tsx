import { AI_PROJECT_RUN_SHARE, aiProjectCapEur, getExamStatus } from "@pylab/services";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ExamStartActions } from "@/components/exam/start-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link, redirect } from "@/i18n/navigation";
import { type ExamTrack, examBase } from "@/lib/exam-paths";
import { requireLearner } from "@/lib/session";

const eyebrowClass = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * The level exam's introduction (board E1, `/app/exam`): its parts with their time and what each needs, the fixed
 * rules (no tutor, no paste, run before handing in, retake only the missing parts), and Start once the exam is open.
 * In P4–P5 the fourth part is the final project, with how it is judged (#166). An attempt whose project is being
 * assessed goes to the assessment (E2).
 *
 * `track` "ai" (`/app/ai/exam`, #20): the AI track's exam. Same parts and rules; it opens after A1–A4, its project calls
 * a real model under a cap per attempt (said here with the cap), and passing it completes the track, not a level.
 */
export async function ExamIntroPage({ locale, track }: { locale: string; track: ExamTrack }) {
  const base = examBase(track);
  const ai = track === "ai";
  const learner = await requireLearner(base);
  const status = await getExamStatus(learner, { locale, track });
  if (status.kind === "no_path") return redirect({ href: ai ? "/app/path" : "/app", locale: await getLocale() });
  if (status.kind === "assessing") return redirect({ href: `${base}/run`, locale: await getLocale() });
  const t = await getTranslations("Exam");
  const tAi = await getTranslations("ExamAi");
  const tBands = await getTranslations("PlacementResult.bands");
  const format = await getFormatter();
  const euros = (value: number) => format.number(value, { style: "currency", currency: "EUR" });

  if (status.kind === "no_exam" || status.kind === "passed") {
    return (
      <main className="mx-auto flex w-full max-w-[720px] flex-col gap-5 px-(--page-gutter) py-12 max-md:py-8">
        <p className={eyebrowClass}>{ai ? tAi("eyebrow") : t("eyebrow")}</p>
        <h1 className="m-0 font-heading text-heading-lg">
          {ai
            ? tAi(status.kind === "passed" ? "passedTitle" : "noExamTitle")
            : status.kind === "passed"
              ? t(status.completed ? "completedTitle" : "passedTitle", {
                  band: status.earned,
                  name: tBands(status.earned),
                })
              : t("noExamTitle", { band: status.band })}
        </h1>
        <p className="m-0 text-body text-muted-foreground">
          {ai
            ? tAi(status.kind === "passed" ? "passedText" : "noExamText")
            : status.kind === "passed"
              ? t(status.completed ? "completedText" : "passedText")
              : t("noExamText")}
        </p>
        <div className="flex gap-3">
          {status.kind === "passed" ? (
            <Link href={`${base}/result`} className="text-(--link)">
              {t("seeResult")}
            </Link>
          ) : null}
          <Link href="/app" className="text-(--link)">
            {t("backToday")}
          </Link>
        </div>
      </main>
    );
  }

  const { intro } = status;
  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-5 px-(--page-gutter) py-12 max-md:py-8">
      <p className={eyebrowClass}>{ai ? tAi("eyebrow") : t("eyebrow")}</p>
      <h1 className="m-0 font-heading text-heading-lg">
        {ai ? tAi("title") : t("title", { band: intro.band, name: tBands(intro.band) })}
      </h1>
      <p className="m-0 text-body text-muted-foreground">
        {t("lead", { minutes: intro.minutes, parts: intro.parts.length })}
      </p>

      <Card size="sm">
        <ol className="m-0 flex list-none flex-col p-0" aria-label={t("partsLabel")}>
          {intro.parts.map((part, index) => (
            <li
              key={part.part}
              className="flex items-start gap-3 border-t border-halo py-3 first:border-t-0"
              data-testid="exam-intro-part"
            >
              <span
                aria-hidden
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-selected font-mono text-sm text-(--link)"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex flex-wrap items-center gap-2 font-label">
                  {t(`parts.${part.part}.title`)}
                  {part.part === 4 ? (
                    <Badge variant="secondary" shape="square" className="font-mono">
                      {t("parts.4.tag")}
                    </Badge>
                  ) : null}
                </span>
                <span className="text-sm text-muted-foreground">
                  {part.part === 4
                    ? t("parts.4.detail")
                    : t(part.part === 2 && intro.project ? "parts.2.detailProject" : `parts.${part.part}.detail`, {
                        items: part.items,
                        needed: part.part === 1 ? Math.round(part.needed * 100) : part.needed,
                      })}
                </span>
              </div>
              <span className="font-mono text-sm text-muted-foreground">{t("minutes", { minutes: part.minutes })}</span>
            </li>
          ))}
        </ol>
      </Card>

      {intro.carried.length > 0 ? (
        <p className="m-0 text-sm text-muted-foreground" data-testid="exam-carried">
          {t("carried")}
        </p>
      ) : null}

      {intro.project ? (
        <Card size="sm" className="gap-2 bg-selected" data-testid="exam-intro-project">
          <h2 className={eyebrowClass}>{ai ? tAi("projectTitle") : t("projectTitle")}</h2>
          <p className="m-0 text-sm">
            {t("projectText", {
              required: intro.project.exercises.required,
              of: intro.project.exercises.of,
              rubric: intro.project.rubric.required,
              criteria: intro.project.rubric.criteria,
            })}
          </p>
          {ai ? (
            <p className="m-0 text-sm" data-testid="exam-intro-ai-cap">
              {
                await aiProjectCapEur().then((cap) =>
                  tAi("projectCap", { cap: euros(cap), runs: euros(cap * AI_PROJECT_RUN_SHARE) }),
                )
              }
            </p>
          ) : null}
        </Card>
      ) : null}

      <Card size="sm" className="gap-2">
        <h2 className={eyebrowClass}>{t("rulesTitle")}</h2>
        <ul className="m-0 flex flex-col gap-1.5 ps-5">
          <li>{t("rules.noHelp")}</li>
          <li>{t("rules.run")}</li>
          <li>{intro.project ? t("rules.autosave") : t("rules.final")}</li>
          <li>{t("rules.retake", { days: intro.retakeAfterDays })}</li>
        </ul>
      </Card>

      {status.kind === "not_ready" ? (
        <p className="m-0 rounded-(--radius-surface) bg-warning-soft p-3 text-sm" data-testid="exam-not-ready">
          {ai ? tAi("notReady") : t("notReady")}
        </p>
      ) : null}
      {status.kind === "retake_closed" ? (
        <p className="m-0 rounded-(--radius-surface) bg-warning-soft p-3 text-sm" data-testid="exam-retake-closed">
          {t("retakeClosed", {
            date: format.dateTime(status.opensOn, { day: "numeric", month: "long" }),
            sessions: status.sessionsMissing,
          })}
        </p>
      ) : null}
      {status.kind === "in_progress" ? (
        <p className="m-0 text-sm text-muted-foreground" data-testid="exam-resume-note">
          {t("resumeNote")}
        </p>
      ) : null}

      <ExamStartActions
        open={status.kind === "ready" || status.kind === "in_progress"}
        resume={status.kind === "in_progress"}
        track={track}
      />
    </main>
  );
}
