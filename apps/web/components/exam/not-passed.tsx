import type { ExamOutcome } from "@pylab/services";
import { getFormatter, getTranslations } from "next-intl/server";
import { StatusRing } from "@/components/path/path-modules";
import { LinkButton } from "@/components/pylab/link-button";
import { Card } from "@/components/ui/card";
import { examBase } from "@/lib/exam-paths";
import { ProjectReview, ResultPartRow } from "./project-review";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * Board E4, the exam not passed (US-15): the parts passed and kept for 30 days, what each missed part needed, what to
 * train (the objectives missed), the sessions added to the path on them, and the date a new attempt opens. Green and
 * red only for the outcomes; no hidden test, key or item is shown.
 */
export async function ExamNotPassed({ outcome, lang }: { outcome: ExamOutcome; lang: "en" | "it" }) {
  const t = await getTranslations("ExamResult");
  const tExam = await getTranslations("Exam");
  const tAi = await getTranslations("ExamAi");
  // The AI track's exam (#20): its own names, and no level in them.
  const ai = outcome.track === "ai";
  const format = await getFormatter();
  const passed = outcome.parts.filter((part) => part.passed);
  const missing = outcome.parts.filter((part) => !part.passed);
  const training = outcome.training;
  const next = training?.next ?? null;
  // P4–P5: writing code is the only part missing, and the project is why (#166): say so instead of the part's name.
  const project = outcome.project;
  const exercisesEnough = outcome.parts.some((part) => part.part === 2 && part.score >= part.needed);
  const projectLead =
    project && exercisesEnough && missing.length === 1 && missing[0]?.part === 2
      ? !project.testsPassed
        ? t("projectTestsLead")
        : project.rubric === "not_met"
          ? t("projectRubricLead")
          : null
      : null;

  return (
    <main className="mx-auto flex w-full max-w-[600px] flex-col gap-5 px-(--page-gutter) py-12 max-md:py-8">
      <p className={eyebrow}>{ai ? tAi("resultEyebrow") : t("notPromotedEyebrow", { band: outcome.band })}</p>
      <h1 className="m-0 font-heading text-heading-lg" data-testid="exam-result-title">
        {passed.length > 0
          ? t("almostTitle")
          : ai
            ? tAi("notPassedTitle")
            : t("notPromotedTitle", { band: outcome.band })}
      </h1>
      <p className="m-0 text-body text-muted-foreground" data-testid="exam-result-lead">
        {passed.length > 0
          ? `${t("keptLead", { passed: passed.length, total: outcome.parts.length, days: outcome.partialValidDays })} `
          : null}
        {projectLead ??
          t("missingLead", {
            count: missing.length,
            parts: format.list(
              missing.map((part) => tExam(`parts.${part.part}.title`)),
              { type: "conjunction" },
            ),
          })}
      </p>

      <Card size="sm">
        <ul className="m-0 flex list-none flex-col p-0">
          {outcome.parts.map((part) => (
            <ResultPartRow key={part.part} part={part} project={project} withNeeded />
          ))}
        </ul>
      </Card>

      {project ? <ProjectReview project={project} improveFirst /> : null}

      {training && training.missed.length > 0 ? (
        <Card size="sm" className="gap-3" data-testid="exam-train">
          <h2 className={eyebrow}>{t("trainTitle")}</h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {training.missed.map((objective) => (
              <li key={objective.id} className="flex items-center gap-3" data-testid="exam-train-objective">
                <StatusRing status="upcoming" />
                <span>{objective.focus[lang]}</span>
              </li>
            ))}
          </ul>
          {training.sessions.length > 0 ? (
            <p className="m-0 text-sm text-muted-foreground">{t("trainAdded", { count: training.sessions.length })}</p>
          ) : null}
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {next ? (
          <LinkButton href={`/app/lesson/${next.step.id}`} variant="brand" data-testid="exam-result-continue">
            {next.number === 1 ? t("firstSession") : t("nextSession")}
          </LinkButton>
        ) : training && !training.retry ? (
          <LinkButton href={examBase(outcome.track)} variant="brand" data-testid="exam-result-continue">
            {t("goExam")}
          </LinkButton>
        ) : (
          <LinkButton href="/app" variant="brand" data-testid="exam-result-continue">
            {t("backToday")}
          </LinkButton>
        )}
        {training ? (
          <span className="text-sm text-muted-foreground" data-testid="exam-retry">
            {training.retry
              ? t("retryOn", {
                  date: format.dateTime(training.retry.opensOn, { day: "numeric", month: "long" }),
                  sessions: training.retry.sessionsMissing,
                })
              : t("retryOpen")}
          </span>
        ) : null}
      </div>
    </main>
  );
}
