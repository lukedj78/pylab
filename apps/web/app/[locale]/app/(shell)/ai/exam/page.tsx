import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ExamIntroPage } from "@/components/exam/exam-intro";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamAi");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

/** The AI track's exam, its introduction (board E1, AI variant, `/app/ai/exam`, #20): see `ExamIntroPage`. */
export default async function AiExamPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ExamIntroPage locale={locale} track="ai" />;
}
