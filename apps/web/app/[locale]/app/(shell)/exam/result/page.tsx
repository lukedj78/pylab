import { AI_TRACK_BRANCHES_FROM } from "@pylab/contracts";
import { getAiTrack, getExamOutcome } from "@pylab/services";
import type { Metadata } from "next";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { ExamNotPassed } from "@/components/exam/not-passed";
import { ProjectReview, ResultPartRow } from "@/components/exam/project-review";
import { LinkButton } from "@/components/pylab/link-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { redirect } from "@/i18n/navigation";
import { requireLearner } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamResult");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * The exam's result (board E3, `/app/exam/result`): the level earned, in Pass Green because it was earned, and each
 * part against what it needed. A result without the promotion is board E4 (#31): what is missing, the path updated on
 * it, the retry date. The P3 exam passed opens the AI branch: its button leads to the opening screen (N4) the first time.
 */
export default async function ExamResultPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const learner = await requireLearner("/app/exam/result");
  const outcome = await getExamOutcome(learner, { locale });
  if (!outcome) return redirect({ href: "/app/exam", locale: await getLocale() });
  if (!outcome.promoted) return <ExamNotPassed outcome={outcome} lang={locale === "it" ? "it" : "en"} />;
  const t = await getTranslations("ExamResult");
  const tBands = await getTranslations("PlacementResult.bands");
  const promoted = outcome.promoted;
  // The top exam completes the scale: "you completed P5", not a new level.
  const completed = promoted && outcome.completesScale;
  // The P3 exam opens the AI branch: the first time, the way on is its opening screen (N4, #16), once.
  const ai = promoted && outcome.band === AI_TRACK_BRANCHES_FROM ? await getAiTrack(learner).catch(() => null) : null;
  const openingNext = ai !== null && ai.state.kind !== "closed" && !ai.introSeen;

  return (
    <main className="mx-auto flex w-full max-w-[600px] flex-col items-center gap-5 px-(--page-gutter) py-12 text-center max-md:py-8">
      <p className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">{t("eyebrow")}</p>
      {promoted ? (
        <Badge
          variant="success"
          shape="square"
          className="size-24 justify-center border-2 border-(--success) font-mono text-heading-lg"
          data-testid="exam-earned-band"
        >
          {outcome.target}
        </Badge>
      ) : null}
      <h1 className="m-0 font-heading text-heading text-balance" data-testid="exam-result-title">
        {completed
          ? t("completedTitle", { band: outcome.target, name: tBands(outcome.target) })
          : promoted
            ? t("promotedTitle", { band: outcome.target, name: tBands(outcome.target) })
            : t("notPromotedTitle", { band: outcome.band })}
      </h1>
      <p className="m-0 text-body text-muted-foreground">
        {completed
          ? t("completedLead")
          : promoted
            ? outcome.nextPathReady
              ? t(outcome.project ? "promotedLeadProject" : "promotedLead")
              : t(outcome.project ? "promotedNextSoonProject" : "promotedNextSoon", { band: outcome.target })
            : t("notPromotedLead")}
      </p>

      <Card size="sm" className="w-full text-start">
        <ul className="m-0 flex list-none flex-col p-0">
          {outcome.parts.map((part) => (
            <ResultPartRow key={part.part} part={part} project={outcome.project} withNeeded={false} />
          ))}
        </ul>
      </Card>

      {outcome.project ? <ProjectReview project={outcome.project} improveFirst={false} /> : null}
      {outcome.project?.rubric ? <p className="m-0 text-caption text-muted-foreground">{t("reviewFootnote")}</p> : null}

      {openingNext ? (
        // Not prefetched: opening the screen is what records it as seen.
        <LinkButton href="/app/ai" prefetch={false} variant="brand" data-testid="exam-result-continue">
          {t("seeAiBranch")}
        </LinkButton>
      ) : (
        <LinkButton href="/app" variant="brand" data-testid="exam-result-continue">
          {promoted && outcome.nextPathReady ? t("startNext", { band: outcome.target }) : t("backToday")}
        </LinkButton>
      )}
    </main>
  );
}
