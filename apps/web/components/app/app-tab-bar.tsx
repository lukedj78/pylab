"use client";

import { useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/icon";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * The phone's bottom bar (boards C1-phone, C6-phone, D1-phone): Today, Path, Review and Account, each with its icon, the
 * current one marked and in Run Cyan (a cyan bar above it; the text stays Night Ink, as cyan text fails contrast).
 * Below `md` only: from `md` up the sections are in the header (AppNav).
 */
const TABS: readonly { href: string; key: string; icon: IconName }[] = [
  { href: "/app", key: "today", icon: "house" },
  { href: "/app/path", key: "path", icon: "map-pin" },
  { href: "/app/review", key: "review", icon: "rotate-ccw" },
  { href: "/app/account", key: "account", icon: "user" },
];

function isCurrent(pathname: string, href: string): boolean {
  if (href === "/app") return pathname === href || pathname.startsWith("/app/milestones");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppTabBar() {
  const t = useTranslations("App");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("tabs")}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-halo bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="m-0 flex list-none p-0">
        {TABS.map((tab) => {
          const current = isCurrent(pathname, tab.href);
          return (
            <li key={tab.key} className="flex-1">
              <Link
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs text-foreground no-underline",
                  current && "border-brand bg-selected font-label",
                )}
              >
                <Icon name={tab.icon} />
                {t(tab.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
