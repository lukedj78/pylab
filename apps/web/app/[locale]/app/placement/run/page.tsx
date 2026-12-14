import { getPlacementView } from "@pylab/services";
import type { Metadata } from "next";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { PlacementRun } from "@/components/placement/placement-run";
import { redirect } from "@/i18n/navigation";
import { requireLearner } from "@/lib/session";

// Handing in code runs it in the server sandbox (a microVM start, the run, the stop): give the action room.
export const maxDuration = 120;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Placement");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * The placement test under way (boards B2/B3, `/app/placement/run`): the one item the test asks now, a closed one
 * or code. With no test open, back to B1; once it is over, the result (B4).
 */
export default async function PlacementRunPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const learner = await requireLearner("/app/placement/run");
  const view = await getPlacementView(learner, { locale });
  if (view.kind === "none") return redirect({ href: "/app/placement", locale: await getLocale() });
  if (view.kind === "done") return redirect({ href: "/app/placement/result", locale: await getLocale() });
  return <PlacementRun key={view.item.id} view={view} lang={locale === "it" ? "it" : "en"} />;
}
