import { getExamOutcome, getExamView } from "@pylab/services";
import type { Metadata } from "next";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { ExamAssessing } from "@/components/exam/exam-assessing";
import { ExamRun } from "@/components/exam/exam-run";
import { redirect } from "@/i18n/navigation";
import { requireLearner } from "@/lib/session";

// Handing in code runs it in the server sandbox (a microVM start, the run, the stop): give the action room. After the
// final project's hand-in, the assessor's runs are asked after the response (`after`, #166), within this same limit:
// a call starts only if it can end in time (exam/actions.ts), and the page asks for the rest in a new request.
export const maxDuration = 300;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Exam");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ item?: string | string[] }> };

/**
 * The exam under way (board E2, `/app/exam/run`): the item the attempt asks now, or the exercise picked in a code part
 * (`?item=`). Once the final project is handed in and its review is under way, the assessment (#166). With no exam
 * open, back to E1 (or to the result once it is over).
 */
export default async function ExamRunPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const learner = await requireLearner("/app/exam/run");
  const { item } = await searchParams;
  const view = await getExamView(learner, { locale, itemId: typeof item === "string" ? item : undefined });
  if (view.kind === "assessing") return <ExamAssessing assessment={view.assessment} />;
  if (view.kind === "none") {
    // Just finished (the last answer came from another tab): the result; otherwise E1.
    const outcome = await getExamOutcome(learner, { locale });
    const fresh = outcome && Date.now() - outcome.finishedAt.getTime() < 10 * 60_000;
    return redirect({ href: fresh ? "/app/exam/result" : "/app/exam", locale: await getLocale() });
  }
  return <ExamRun key={view.item.id} view={view} lang={locale === "it" ? "it" : "en"} />;
}
