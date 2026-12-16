import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ExamIntroPage } from "@/components/exam/exam-intro";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Exam");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

/** The level exam's introduction (board E1, `/app/exam`): see `ExamIntroPage`. */
export default async function ExamPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ExamIntroPage locale={locale} track="python" />;
}
