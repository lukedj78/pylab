import { getExamOutcome } from "@pylab/services";
import type { Metadata } from "next";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { ExamNotPassed } from "@/components/exam/not-passed";
import { LinkButton } from "@/components/pylab/link-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { redirect } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { requireLearner } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamResult");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * The exam's result (board E3, `/app/exam/result`): the level earned, in Pass Green because it was earned, and each
 * part against what it needed. A result without the promotion is board E4 (#31): what is missing, the path updated on
 * it, the retry date.
 */
export default async function ExamResultPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const learner = await requireLearner("/app/exam/result");
  const outcome = await getExamOutcome(learner, { locale });
  if (!outcome) return redirect({ href: "/app/exam", locale: await getLocale() });
  if (!outcome.promoted) return <ExamNotPassed outcome={outcome} lang={locale === "it" ? "it" : "en"} />;
  const t = await getTranslations("ExamResult");
  const tExam = await getTranslations("Exam");
  const tBands = await getTranslations("PlacementResult.bands");
  const promoted = outcome.promoted;
  // The top exam completes the scale: "you completed P5", not a new level.
  const completed = promoted && outcome.completesScale;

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
              ? t("promotedLead")
              : t("promotedNextSoon", { band: outcome.target })
            : t("notPromotedLead")}
      </p>

      <Card size="sm" className="w-full text-start">
        <ul className="m-0 flex list-none flex-col p-0">
          {outcome.parts.map((part) => (
            <li
              key={part.part}
              className="flex items-center justify-between gap-3 border-t border-halo py-3 first:border-t-0"
              data-testid={`exam-result-part-${part.part}`}
            >
              <span>{tExam(`parts.${part.part}.title`)}</span>
              <span className={cn("font-mono text-sm", part.passed ? "text-(--success)" : "text-(--destructive)")}>
                <span aria-hidden>{part.passed ? "✓ " : "✗ "}</span>
                <span className="sr-only">{part.passed ? t("passed") : t("notPassed")} · </span>
                {part.carried
                  ? t("carried")
                  : part.part === 1
                    ? t("percent", { value: Math.round(part.score * 100) })
                    : t("count", { score: part.score, of: part.of })}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <LinkButton href="/app" variant="brand" data-testid="exam-result-continue">
        {promoted && outcome.nextPathReady ? t("startNext", { band: outcome.target }) : t("backToday")}
      </LinkButton>
    </main>
  );
}
