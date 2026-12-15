import { pathBands } from "@pylab/contracts";
import { getPlacementOutcome } from "@pylab/services";
import type { Metadata } from "next";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { PlacementResultActions } from "@/components/placement/result-actions";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { redirect } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { requireLearner } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("PlacementResult");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

const BANDS = ["P1", "P2", "P3", "P4", "P5"] as const;
const SKILLS = ["read_code", "write_code", "debug", "concepts"] as const;
const SCALE_MIN = 10;
const SCALE_MAX = 90;

/**
 * The placement test's result (board B4, `/app/placement/result`): the level on the P scale, one bar per skill, the
 * tutor's note and one primary action, start the path. Always an estimate, never a certification.
 */
export default async function PlacementResultPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const learner = await requireLearner("/app/placement/result");
  const outcome = await getPlacementOutcome(learner, { locale });
  if (!outcome) return redirect({ href: "/app/placement", locale: await getLocale() });
  const t = await getTranslations("PlacementResult");
  const tSkills = await getTranslations("Placement.skills");
  const band = outcome.overall.band;
  const pathFrom = pathBands(outcome.path).from;
  const onPath = outcome.currentPath === outcome.startPath;
  const measured = SKILLS.filter((skill) => outcome.skills[skill].answered > 0);
  const even = new Set(measured.map((skill) => outcome.skills[skill].band)).size <= 1;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-(--page-gutter) py-12 max-md:py-8">
      <p className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">{t("eyebrow")}</p>
      <h1 className="m-0 font-heading text-heading-lg" data-testid="placement-band">
        {t("title", { band, name: t(`bands.${band}`) })}
      </h1>
      <p className="m-0 text-body text-muted-foreground">{t(`lead.${band}`)}</p>

      <ol aria-label={t("scale")} className="m-0 grid list-none grid-cols-5 gap-2 p-0">
        {BANDS.map((entry) => (
          <li
            key={entry}
            aria-current={entry === band ? "true" : undefined}
            className={cn(
              "rounded-(--radius-sm) py-2.5 text-center font-mono text-sm text-muted-foreground",
              entry === band && "bg-brand font-label text-brand-foreground",
            )}
          >
            {entry}
            {entry === band ? <span className="sr-only"> · {t("eyebrow")}</span> : null}
          </li>
        ))}
      </ol>

      <Card size="sm" className="gap-4">
        <h2 className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">{t("bySkill")}</h2>
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {SKILLS.map((skill) => {
            const estimate = outcome.skills[skill];
            const known = estimate.answered > 0;
            // A measured skill always shows a sliver: an empty bar would read as "not measured".
            const value = known
              ? Math.max(4, Math.round(((estimate.score - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100))
              : 0;
            return (
              <li key={skill} className="flex flex-col gap-2" data-testid={`placement-skill-${skill}`}>
                <p className="m-0 flex justify-between gap-3 text-sm">
                  <span>{tSkills(`${skill}.title`)}</span>
                  <span className="font-mono text-(--link)">{known ? estimate.band : t("notMeasured")}</span>
                </p>
                {/* The band beside it is the reading; the bar only draws it (a percentage would mean nothing). */}
                <Progress value={value} aria-hidden className="[--progress-thickness:8px]" />
              </li>
            );
          })}
        </ul>
      </Card>

      <aside
        className="flex flex-col gap-1 rounded-(--radius-surface) border border-violet bg-violet-soft p-4"
        data-testid="placement-tutor-note"
      >
        <p className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-violet">{t("tutor")}</p>
        <p className="m-0">
          {even || !outcome.weakest ? t("tutorEven") : t("tutorNote", { skill: tSkills(`${outcome.weakest}.title`) })}
        </p>
      </aside>

      {outcome.earnedBand && BANDS.indexOf(outcome.earnedBand) > BANDS.indexOf(band) ? (
        <p className="m-0 rounded-(--radius-surface) bg-info-soft p-3 text-sm" data-testid="placement-earned-note">
          {t("earnedNote", { earned: outcome.earnedBand })}
        </p>
      ) : null}

      {outcome.pathReady ? null : (
        <p className="m-0 rounded-(--radius-surface) bg-warning-soft p-3 text-sm" data-testid="placement-not-ready">
          {t("notReady", { path: pathFrom, start: pathBands(outcome.startPath).from })}
        </p>
      )}

      {outcome.currentPath && !onPath ? (
        <p className="m-0 text-sm text-muted-foreground" data-testid="placement-switch-note">
          {t("switchNote", { current: pathBands(outcome.currentPath).from })}
        </p>
      ) : null}

      <PlacementResultActions
        attemptId={outcome.attemptId}
        onPath={onPath}
        label={
          onPath
            ? t("continueToday")
            : outcome.currentPath
              ? t("switchPath", { path: pathBands(outcome.startPath).from })
              : outcome.pathReady
                ? t("startPath", { path: pathFrom })
                : t("startFallback", { path: pathBands(outcome.startPath).from })
        }
      />
    </main>
  );
}
