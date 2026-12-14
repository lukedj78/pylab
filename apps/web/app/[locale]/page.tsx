import { getTranslations, setRequestLocale } from "next-intl/server";

/** A placeholder until the boards are approved: the name, one line, and that the beta is by invitation. */
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  return (
    <main>
      <h1>{t("title")}</h1>
      <p>{t("tagline")}</p>
      <p>{t("soon")}</p>
    </main>
  );
}
