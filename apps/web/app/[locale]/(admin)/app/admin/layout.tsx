import { listInvites } from "@pylab/services";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { adminAreas, requirePermission } from "@/lib/access";
import { AdminShell, type NavGroup } from "./_components/admin-shell";
import { ADMIN_NAV_COOKIE } from "./_components/nav-cookie";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

const EXPIRING_DAYS = 3;

/** Invites still open that run out within three days: the number on the Invites entry (board J0). */
async function expiringInvites(locale: string): Promise<number> {
  const actor = await requirePermission(locale, { invite: ["manage"] });
  const limit = Date.now() + EXPIRING_DAYS * 24 * 60 * 60 * 1000;
  return (await listInvites(actor)).filter((i) => i.status === "active" && i.expiresAt.getTime() <= limit).length;
}

/**
 * Area I: the admin pages inside their shell (sidebar, phone drawer, breadcrumb: boards J0–J3). The gate runs here,
 * before anything streams: no session goes to sign-in, a session without any admin section gets 403 (X5). Each page
 * checks its own permission again. Each entry is shown only to those who may open it.
 */
export default async function AdminLayout({ children, params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const areas = await adminAreas();
  if (!Object.values(areas).some(Boolean)) await requirePermission(locale, { user: ["list"] });
  const [t, jar, expiring] = await Promise.all([
    getTranslations("Admin"),
    cookies(),
    areas.invites ? expiringInvites(locale) : Promise.resolve(0),
  ]);
  const groups: NavGroup[] = [
    {
      id: "overview",
      label: "",
      items: areas.metrics
        ? [{ href: "/app/admin/overview", label: t("tabs.overview"), icon: "layout-dashboard" as const }]
        : [],
    },
    {
      id: "people",
      label: t("groups.people"),
      items: [
        ...(areas.users ? [{ href: "/app/admin/users", label: t("tabs.users"), icon: "users" as const }] : []),
        ...(areas.invites
          ? [
              {
                href: "/app/admin/invites",
                label: t("tabs.invites"),
                icon: "mail" as const,
                badge: expiring > 0 ? { count: expiring, label: t("expiring", { count: expiring }) } : undefined,
              },
            ]
          : []),
      ],
    },
    {
      id: "content",
      label: t("groups.content"),
      // The badge of failing tests comes with the nightly checks (#7): until the data exists, there is none.
      items: areas.items ? [{ href: "/app/admin/items", label: t("tabs.items"), icon: "book-open" as const }] : [],
    },
    {
      id: "costs",
      label: t("groups.costs"),
      items: [
        ...(areas.spend ? [{ href: "/app/admin/spend", label: t("tabs.spend"), icon: "wallet" as const }] : []),
        ...(areas.metrics
          ? [{ href: "/app/admin/metrics", label: t("tabs.metrics"), icon: "chart-column" as const }]
          : []),
      ],
    },
  ].filter((g) => g.items.length > 0);
  return (
    <AdminShell
      groups={groups}
      initialCollapsed={jar.get(ADMIN_NAV_COOKIE)?.value === "collapsed"}
      labels={{
        nav: t("tabs.label"),
        menu: t("menu"),
        menuTitle: t("menuTitle"),
        menuDescription: t("menuDescription"),
        close: t("close"),
        collapse: t("collapse"),
        expand: t("expand"),
        breadcrumb: t("breadcrumb"),
        root: t("root"),
        backToApp: t("backToApp"),
        devTools: t("devTools"),
      }}
    >
      {children}
    </AdminShell>
  );
}
