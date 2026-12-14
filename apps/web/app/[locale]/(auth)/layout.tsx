import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { AuthPanel } from "@/components/pylab/auth/auth-panel";
import { Wordmark } from "@/components/pylab/wordmark";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * Area A of the boards, the screens of access (sign in, the code, the invite): on a computer a photo with the promise
 * on the left and the form on the right, on a phone the form alone under the mark.
 */
export default async function AuthLayout({ children, params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <div className="grid min-h-dvh bg-page lg:grid-cols-2">
      <AuthPanel />
      <div className="flex min-h-dvh flex-col lg:min-h-0">
        <header className="flex h-16 flex-none items-center px-4 sm:px-8 lg:hidden">
          <Wordmark />
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
