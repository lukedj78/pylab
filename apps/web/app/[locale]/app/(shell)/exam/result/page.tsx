import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ExamResultPage } from "@/components/exam/exam-result";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamResult");
  return { title: t("eyebrow") };
}

type Props = { params: Promise<{ locale: string }> };

/** The exam's result (boards E3, E4, `/app/exam/result`): see `ExamResultPage`. */
export default async function ExamResultRoute({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ExamResultPage locale={locale} track="python" />;
}
