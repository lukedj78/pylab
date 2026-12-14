"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

/**
 * The learner's sections (Today, Path, Review, as on boards C1, D1 and C6), the current one marked.
 * Desktop only: on a phone the boards (C1, C6) put the sections in a bottom bar, and in the header they would push the
 * page wider than the screen.
 */
const SECTIONS = [
  { href: "/app", key: "today" },
  { href: "/app/path", key: "path" },
  { href: "/app/review", key: "review" },
] as const;

export function AppNav() {
  const t = useTranslations("App");
  const pathname = usePathname();
  return (
    <nav aria-label={t("nav")} className="flex items-center gap-1 max-md:hidden">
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
