import { usernameBase } from "@pylab/contracts";
import { getIdentity } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProfileStep } from "@/components/account/profile-step";
import { Wordmark } from "@/components/pylab/wordmark";
import { Card } from "@/components/ui/card";
import { redirect } from "@/i18n/navigation";
import { currentAccess } from "@/lib/access";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Profile");
  return { title: t("setup.metaTitle") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * "Your profile" (board K1, `/app/profile`): shown once, right after the first sign-in (by code or by invite), before
 * the app and the passkey offer. Someone who already finished or skipped it, or an admin seeing the app as them for
 * support, goes straight to Today. The name and username are suggested from the address, so one press of "Continue"
 * is enough.
 */
export default async function ProfilePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await currentAccess();
  if (!access) return redirect({ href: { pathname: "/sign-in", query: { next: `/${locale}/app/profile` } }, locale });
  const identity = access.impersonatedBy ? null : await getIdentity({ userId: access.caller.userId }).catch(() => null);
  if (!identity || identity.completed) return redirect({ href: "/app", locale });
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="flex h-14 flex-none items-center px-6">
        <Wordmark href="/app" />
      </header>
      <main className="flex flex-1 justify-center px-4 py-8 sm:px-6 sm:py-10">
        <Card className="h-fit w-full max-w-140 gap-5 p-6 sm:p-8">
          <ProfileStep
            initial={{ name: identity.name, username: usernameBase(identity.email), avatar: identity.avatar }}
          />
        </Card>
      </main>
    </div>
  );
}
