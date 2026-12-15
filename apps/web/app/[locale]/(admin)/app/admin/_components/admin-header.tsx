import { getTranslations } from "next-intl/server";
import { Wordmark } from "@/components/pylab/wordmark";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { AdminTabs } from "./admin-tabs";

/**
 * The admin header (boards I1–I5): the mark, the admin badge, the sections the caller may open, and back to the app.
 * Each tab is shown only to those who may open it. The dev tools link is for any admin who sees this header.
 */
export async function AdminHeader({
  areas,
}: {
  areas: { users: boolean; invites: boolean; items: boolean; spend: boolean; metrics: boolean };
}) {
  const t = await getTranslations("Admin");
  const tabs = [
    ...(areas.users ? [{ href: "/app/admin/users", label: t("tabs.users") }] : []),
    ...(areas.invites ? [{ href: "/app/admin/invites", label: t("tabs.invites") }] : []),
    ...(areas.items ? [{ href: "/app/admin/items", label: t("tabs.items") }] : []),
    ...(areas.spend ? [{ href: "/app/admin/spend", label: t("tabs.spend") }] : []),
    ...(areas.metrics ? [{ href: "/app/admin/metrics", label: t("tabs.metrics") }] : []),
  ];
  return (
    <header className="flex min-h-14 flex-none flex-wrap items-center gap-x-6 gap-y-2 border-b border-border-muted bg-background px-4 py-2 sm:px-6">
      <div className="flex items-center gap-3">
        <Wordmark href="/app" />
        <Badge variant="violet" shape="square" className="font-mono">
          admin
        </Badge>
      </div>
      <AdminTabs tabs={tabs} label={t("tabs.label")} />
      <span className="ms-auto flex items-center gap-4">
        {/* The showcase and the email previews (/dev): open to an admin, a 404 to anyone else (lib/dev-only.ts). */}
        <Link href="/dev" className="text-sm text-link underline underline-offset-[0.25em]">
          {t("devTools")}
        </Link>
        <Link href="/app" className="text-sm text-link underline underline-offset-[0.25em]">
          {t("backToApp")}
        </Link>
      </span>
    </header>
  );
}
