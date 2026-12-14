import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthCard, AuthColumn, AuthHeading } from "@/components/pylab/auth/auth-parts";
import { InviteCodeForm } from "@/components/pylab/auth/invite-code-form";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Invite" });
  return { title: t("enter.title") };
}

/** "I have an invite" (A1): paste the link or the code from the invitation, then on to that invite's page (A4). */
export default async function InviteEntryPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Invite");
  return (
    <AuthColumn>
      <AuthHeading title={t("enter.title")} lead={t("enter.lead")} />
      <AuthCard>
        <InviteCodeForm />
      </AuthCard>
    </AuthColumn>
  );
}
