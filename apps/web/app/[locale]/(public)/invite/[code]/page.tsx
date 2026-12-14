import { lookupInvite } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthCard, AuthColumn } from "@/components/pylab/auth/auth-parts";
import { InviteFlow } from "@/components/pylab/auth/invite-flow";
import { LinkButton } from "@/components/pylab/link-button";
import { acceptInviteAction } from "../actions";

type Props = { params: Promise<{ locale: string; code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Invite" });
  return { title: t("eyebrow"), robots: { index: false, follow: false } };
}

/**
 * A4, the invite landing. A valid link asks for the email of the new account; an expired, used, revoked or unknown one
 * says so (all alike: nothing tells which codes exist) and leads home.
 */
export default async function InvitePage({ params }: Props) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Invite");
  const invite = await lookupInvite(decodeURIComponent(code));

  if (invite?.status !== "active") {
    return (
      <AuthColumn>
        <AuthCard>
          <p role="alert" className="font-mono text-[11px] font-medium tracking-[0.1em] text-destructive uppercase">
            {t("expired.eyebrow")}
          </p>
          <p className="text-body text-foreground">{t("expired.body")}</p>
          <LinkButton href="/" variant="secondary" size="lg" className="w-full">
            {t("expired.home")}
          </LinkButton>
        </AuthCard>
      </AuthColumn>
    );
  }

  return (
    <InviteFlow code={code} inviterName={invite.inviterName} next={`/${locale}/app`} accept={acceptInviteAction} />
  );
}
