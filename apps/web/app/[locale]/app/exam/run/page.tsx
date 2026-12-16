import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { renderExamRun } from "@/components/exam/exam-run-page";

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
  const { item } = await searchParams;
  return renderExamRun(locale, "python", typeof item === "string" ? item : undefined);
}
