import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HomeCta, HomeHero, HomeHow } from "@/components/home/home-sections";
import { LevelGraph } from "@/components/home/level-graph";
import { currentAccess } from "@/lib/access";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Landing" });
  return { title: { absolute: `PyLab · ${t("title")}` } };
}

/**
 * H1, the public home: the hero with a lesson that writes itself, the levels as a GitHub-style graph (the Python main
 * line P1–P5 and the AI branch off P3), how it works, and the way in. Still by invitation: no prices, no plans. Signed
 * in already: straight on to Today.
 */
export default async function Home({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (await currentAccess()) redirect(`/${locale}/app`);
  return (
    <>
      <HomeHero />
      <LevelGraph />
      <HomeHow />
      <HomeCta />
    </>
  );
}
