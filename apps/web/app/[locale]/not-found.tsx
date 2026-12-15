import { getTranslations } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { SystemPage } from "@/components/system/system-page";

/** X1: any path under a locale that is no page. Sends the person back to Today (sign-in first when signed out). */
export default async function NotFound() {
  const t = await getTranslations("System");
  return (
    <SystemPage signIn={t("signIn")} code={t("notFound.code")} title={t("notFound.title")}>
      <p className="text-body text-muted-foreground">{t("notFound.body")}</p>
      <LinkButton href="/app" variant="brand" size="lg">
        {t("notFound.back")}
      </LinkButton>
    </SystemPage>
  );
}
