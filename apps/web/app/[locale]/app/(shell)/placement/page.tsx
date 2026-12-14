import { getPlacementStatus, getProfile } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlacementStartActions } from "@/components/placement/start-actions";
import { Card } from "@/components/ui/card";
import { requireLearner } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Placement");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

const SKILLS = [
  { skill: "read_code", glyph: ">_" },
  { skill: "write_code", glyph: "{ }" },
  { skill: "debug", glyph: "!" },
  { skill: "concepts", glyph: "?" },
] as const;

/**
 * The placement test's start (board B1, `/app/placement`): what it is, its four parts, and one primary action, Start
 * or Resume when a test is under way. "I have never programmed" skips it for P1, before any path. Taken again (from B4
 * or the Path page) it measures progress: the result stays an estimate and never lowers a level earned by exam.
 */
export default async function PlacementPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const learner = await requireLearner("/app/placement");
  const t = await getTranslations("Placement");
  const [status, profile] = await Promise.all([getPlacementStatus(learner, { locale }), getProfile(learner)]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-(--page-gutter) py-12 max-md:py-8">
      <p className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">{t("eyebrow")}</p>
      <h1 className="m-0 font-heading text-heading-lg">{t("title")}</h1>
      <p className="m-0 text-body text-muted-foreground">{t("lead")}</p>
      <ul className="m-0 grid list-none grid-cols-4 gap-3 p-0 max-md:grid-cols-2">
        {SKILLS.map(({ skill, glyph }) => (
          <li key={skill}>
            <Card size="sm" className="h-full gap-1">
              <span aria-hidden className="font-mono text-lg text-(--link)">
                {glyph}
              </span>
              <h2 className="m-0 font-label text-body">{t(`skills.${skill}.title`)}</h2>
              <p className="m-0 text-sm text-muted-foreground">{t(`skills.${skill}.text`)}</p>
            </Card>
          </li>
        ))}
      </ul>
      {status.open ? (
        <p className="m-0 text-sm text-muted-foreground" data-testid="placement-resume-note">
          {t("resumeNote", { answered: status.answered, total: status.total })}
        </p>
      ) : null}
      {/* A retake (US-6): already on a path, "Start from P1" has nothing to skip. */}
      <PlacementStartActions resume={status.open} offerP1={!profile?.currentPath} />
    </main>
  );
}
