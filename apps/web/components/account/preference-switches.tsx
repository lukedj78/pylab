"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@/components/ui/segmented-control";
import { usePathname, useRouter } from "@/i18n/navigation";
import { type Locale, routing } from "@/i18n/routing";
import { applyTheme, THEMES, type Theme } from "@/lib/theme";

/** Each language in its own words, so it can be found whatever the page's language (board F1). */
const LANGUAGE_NAMES: Record<Locale, string> = { it: "Italiano", en: "English" };
/** Italian first, as on the board. */
const LANGUAGES = [...routing.locales].sort((a, b) => (a === "it" ? -1 : b === "it" ? 1 : 0));

/**
 * The interface's language (the lessons' code stays in English). Changing it reloads this page in the other language;
 * next-intl keeps the choice in its locale cookie for the next visit.
 */
export function LanguageSwitch() {
  const t = useTranslations("Account.profile");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <SegmentedControl<Locale>
      aria-label={t("language")}
      size="sm"
      value={locale}
      disabled={pending}
      onValueChange={(next) => {
        if (next && next !== locale) startTransition(() => router.replace(pathname, { locale: next }));
      }}
    >
      <SegmentedControlIndicator />
      {LANGUAGES.map((code) => (
        <SegmentedControlItem key={code} value={code} lang={code}>
          {LANGUAGE_NAMES[code]}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

/** Light, dark or the system's: applied at once and kept on this device (lib/theme.ts). */
export function ThemeSwitch({ initial }: { initial: Theme }) {
  const t = useTranslations("Account.profile");
  const [theme, setTheme] = useState<Theme>(initial);
  return (
    <SegmentedControl<Theme>
      aria-label={t("theme")}
      size="sm"
      value={theme}
      onValueChange={(next) => {
        if (!next) return;
        setTheme(next);
        applyTheme(next);
      }}
    >
      <SegmentedControlIndicator />
      {THEMES.map((option) => (
        <SegmentedControlItem key={option} value={option}>
          {t(`themes.${option}`)}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
