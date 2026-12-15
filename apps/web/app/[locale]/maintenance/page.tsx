import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ReloadButton } from "@/components/system/reload-button";
import { SystemPage } from "@/components/system/system-page";
import { maintenanceEnd } from "@/lib/maintenance";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "System" });
  return { title: t("maintenance.title") };
}

/** X3: the maintenance window. Served at /maintenance, and in place of every page while MAINTENANCE_MODE is on. */
export default async function Maintenance({ params }: Props) {
  await connection(); // the end time is read when the page is asked for, not when it is built
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("System");
  const time = maintenanceEnd(process.env, locale);
  return (
    <SystemPage code={t("maintenance.code")} title={t("maintenance.title")}>
      <p className="text-body text-muted-foreground">
        {time ? `${t("maintenance.until", { time })} ` : ""}
        {t("maintenance.body")}
      </p>
      <ReloadButton>{t("maintenance.reload")}</ReloadButton>
    </SystemPage>
  );
}
