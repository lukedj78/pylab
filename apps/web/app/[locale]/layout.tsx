import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { routing } from "@/i18n/routing";
import { APPLY_THEME_SCRIPT } from "@/lib/theme";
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
        {/* The chosen theme (account page), or the system's: set before the first paint, so the page never flashes. */}
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script (lib/theme.ts), no input in it. */}
        <script dangerouslySetInnerHTML={{ __html: APPLY_THEME_SCRIPT }} />
      </head>
      <body>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
