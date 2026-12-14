import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignInFlow } from "@/components/pylab/auth/sign-in-flow";
import { currentAccess } from "@/lib/access";
import { safeNext } from "@/lib/safe-next";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string | string[] }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Auth" });
  return { title: t("signIn.title") };
}

/** A2 (email for a code, or a passkey) and A3 (the code). Signed in already: straight on to where it would lead. */
export default async function SignInPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { next } = await searchParams;
  const after = safeNext(typeof next === "string" ? next : undefined, `/${locale}/app`);
  if (await currentAccess()) redirect(after);
  return <SignInFlow next={after} />;
}
