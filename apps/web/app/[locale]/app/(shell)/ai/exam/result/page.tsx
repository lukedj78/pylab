import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ExamResultPage } from "@/components/exam/exam-result";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamAi");
  return { title: t("resultEyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

/** The AI exam's result (boards E3, E4, AI variant, `/app/ai/exam/result`, #20): see `ExamResultPage`. */
export default async function AiExamResultRoute({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ExamResultPage locale={locale} track="ai" />;
}
