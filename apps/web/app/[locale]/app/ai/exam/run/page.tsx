import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { renderExamRun } from "@/components/exam/exam-run-page";

// The project's hand-in runs every test with the real model (up to two minutes of waiting for it), then the review's
// runs after the response: the same room as the Python exam's page.
export const maxDuration = 300;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamAi");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ item?: string | string[] }> };

/** The AI exam under way (board E2, AI variant, `/app/ai/exam/run`, #20): as `/app/exam/run`, on the AI track. */
export default async function AiExamRunPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { item } = await searchParams;
  return renderExamRun(locale, "ai", typeof item === "string" ? item : undefined);
}
