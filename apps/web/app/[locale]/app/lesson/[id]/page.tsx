import { getLessonView, PracticeError } from "@pylab/services";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, setRequestLocale } from "next-intl/server";
import { LessonFlow } from "@/components/lesson/lesson-flow";
import { redirect } from "@/i18n/navigation";
import { requireLearner } from "@/lib/session";

// Server Actions on this page can wait for a Vercel Sandbox (microVM start, 5 s of run, stop): give them room.
export const maxDuration = 120;

type Props = { params: Promise<{ locale: string; id: string }> };

async function load(id: string) {
  const learner = await requireLearner(`/app/lesson/${id}`);
  try {
    return { learner, view: await getLessonView(learner, id) };
  } catch (error) {
    if (error instanceof PracticeError && error.code === "not_found") notFound();
    // A lesson of the AI track before the track opens (#13): Percorso shows it closed, with what is missing.
    if (error instanceof PracticeError && error.code === "not_reachable") {
      return redirect({ href: "/app/path", locale: await getLocale() });
    }
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const { view } = await load(id);
  return { title: view.title[locale === "it" ? "it" : "en"] };
}

/**
 * The lesson (board C2, `/app/lesson/[id]`): the fixed flow, concept with a runnable example, three exercises, the
 * check. Three columns on a computer, one on a phone. Python runs in the browser with Pyodide; the server's sandbox
 * decides when hidden tests are involved, and takes over when Python cannot start (X7).
 */
export default async function LessonPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { learner, view } = await load(id);
  return <LessonFlow view={view} learnerId={learner.userId} lang={locale === "it" ? "it" : "en"} />;
}
