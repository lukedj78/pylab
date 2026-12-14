import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { routing } from "@/i18n/routing";
import "@/lib/ui-agent-fonts";
// The design system's fonts under the theme's family names (scripts/font-aliases.mjs, issue #49).
import "../pylab-fonts.css";
import "../globals.css";

type Props = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return { title: { default: "PyLab", template: "%s · PyLab" }, description: t("description") };
}

/** Adds `.dark` to the document while the system asks for a dark scheme, and follows it when it changes. */
const FOLLOW_SYSTEM_THEME = `(() => {
  const query = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => document.documentElement.classList.toggle("dark", query.matches);
  apply();
  query.addEventListener("change", apply);
})();`;

/**
 * The document, in the page's language, in PyLab's design (`data-theme="pylab"`, generated from .workflow/DESIGN.md).
 */
export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <html lang={locale} data-theme="pylab" suppressHydrationWarning>
      <head>
        {/* Dark follows the system, set before the first paint so the page never flashes light (DESIGN.md dark-*). */}
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script written here, no input in it. */}
        <script dangerouslySetInnerHTML={{ __html: FOLLOW_SYSTEM_THEME }} />
      </head>
      <body>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
