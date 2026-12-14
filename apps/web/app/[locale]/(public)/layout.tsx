import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { PublicHeader } from "@/components/pylab/public-header";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/** Area A of the boards: the landing, sign-in, the code and the invite, on the page slate under one plain header. */
export default async function PublicLayout({ children, params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <PublicHeader />
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
