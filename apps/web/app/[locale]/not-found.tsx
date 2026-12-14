import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("NotFound");
  return (
    <main>
      <h1>{t("title")}</h1>
      <Link href="/">{t("back")}</Link>
    </main>
  );
}
