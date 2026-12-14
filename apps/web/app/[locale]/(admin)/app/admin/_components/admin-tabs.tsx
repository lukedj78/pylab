"use client";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/** The admin sections as tabs; the current one takes the selection's tint. */
export function AdminTabs({ tabs, label }: { tabs: { href: string; label: string }[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="order-last flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
      {tabs.map((tab) => {
        const current = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap no-underline",
              current ? "bg-brand-soft text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
