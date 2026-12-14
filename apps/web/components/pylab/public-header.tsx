import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Wordmark } from "./wordmark";

/** The header of the public pages (area A): the mark on the left, "Sign in" on the right. */
export async function PublicHeader() {
  const t = await getTranslations("Public");
  return (
    <header className="flex h-16 flex-none items-center justify-between px-4 sm:px-8">
      <Wordmark />
      <Link href="/sign-in" className="text-sm font-medium text-link underline underline-offset-[0.25em]">
        {t("signIn")}
      </Link>
    </header>
  );
}
