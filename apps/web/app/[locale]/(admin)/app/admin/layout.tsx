import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { adminAreas, requirePermission } from "@/lib/access";
import { AdminHeader } from "./_components/admin-header";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Area I: the admin pages under their own header (the admin badge, a tab per section, back to the app). The gate runs
 * here, before anything streams: no session goes to sign-in, a session without any admin section gets 403 (X5). Each
 * page checks its own permission again.
 */
export default async function AdminLayout({ children, params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const areas = await adminAreas();
  if (!Object.values(areas).some(Boolean)) await requirePermission(locale, { user: ["list"] });
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <AdminHeader areas={areas} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">{children}</main>
    </div>
  );
}
