import { redirect } from "@/i18n/navigation";
import { adminAreas } from "@/lib/access";

type Props = { params: Promise<{ locale: string }> };

/** /app/admin is no page of its own: the Overview for an admin, else the first section the caller may open. */
export default async function AdminIndex({ params }: Props) {
  const { locale } = await params;
  const areas = await adminAreas();
  const href = areas.metrics
    ? "/app/admin/overview"
    : areas.users
      ? "/app/admin/users"
      : areas.invites
        ? "/app/admin/invites"
        : areas.items
          ? "/app/admin/items"
          : areas.spend
            ? "/app/admin/spend"
            : "/app/admin/metrics";
  return redirect({ href, locale });
}
