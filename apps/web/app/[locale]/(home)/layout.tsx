import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/** The public home (H1): it draws its own header inside the dark hero, so it lives outside area A's plain header. */
export default async function HomeLayout({ children, params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <div className="flex min-h-dvh flex-col bg-page">{children}</div>;
}
