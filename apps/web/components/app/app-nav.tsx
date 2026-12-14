"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

/** The learner's sections that exist so far (Today, Review; the Path page joins with its issue), the current one marked. */
const SECTIONS = [
  { href: "/app", key: "today" },
  { href: "/app/review", key: "review" },
] as const;

export function AppNav() {
  const t = useTranslations("App");
  const pathname = usePathname();
  return (
    <nav aria-label={t("nav")} className="flex items-center gap-1">
      {SECTIONS.map((section) => (
        <Link
          key={section.key}
          href={section.href}
          aria-current={pathname === section.href ? "page" : undefined}
          className="rounded-(--radius-sm) px-3 py-1.5 text-sm text-foreground no-underline hover:bg-selected aria-[current=page]:bg-selected aria-[current=page]:font-label"
        >
          {t(section.key)}
        </Link>
      ))}
    </nav>
  );
}
