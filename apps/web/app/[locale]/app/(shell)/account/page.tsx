import { accessOf, listMyPasskeys } from "@pylab/services";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { AccountRow, AccountRows, AccountSection } from "@/components/account/account-section";
import { LanguageSwitch, ThemeSwitch } from "@/components/account/preference-switches";
import { Badge } from "@/components/ui/badge";
import { requireCaller } from "@/lib/session";
import { THEME_COOKIE, themeOf } from "@/lib/theme";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: t("title") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * The account (board F1, `/app/account`): who is signed in, the interface's language and theme, the passkeys, and the
 * beta access. In the invite-only beta access is free and whole (PRD Decisions 3): no price, plan or checkout appears
 * here, and with billing on the subscription screens are their own issue, not this page.
 */
export default async function AccountPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const caller = await requireCaller("/app/account");
  const learner = { userId: caller.userId };
  const [t, format, passkeys, access, jar] = await Promise.all([
    getTranslations("Account"),
    getFormatter(),
    listMyPasskeys(learner),
    accessOf(learner),
    cookies(),
  ]);
  return (
    <main className="mx-auto flex max-w-[672px] flex-col gap-4 px-(--page-gutter) py-10 max-md:py-6">
      <h1 className="m-0 font-heading text-heading-lg">{t("title")}</h1>

      <AccountSection id="profile" title={t("profile.heading")}>
        <AccountRows>
          <AccountRow label={t("profile.name")} testId="account-name">
            {caller.name.trim() || "—"}
          </AccountRow>
          <AccountRow label={t("profile.email")} testId="account-email" breakAll>
            {caller.email}
          </AccountRow>
          <AccountRow label={t("profile.language")}>
            <LanguageSwitch />
          </AccountRow>
          <AccountRow label={t("profile.theme")}>
            <ThemeSwitch initial={themeOf(jar.get(THEME_COOKIE)?.value)} />
          </AccountRow>
        </AccountRows>
      </AccountSection>

      <AccountSection id="sign-in" title={t("passkeys.heading")}>
        {passkeys.length > 0 ? (
          <AccountRows>
            {passkeys.map((key) => (
              <AccountRow
                key={key.id}
                testId="passkey-row"
                label={t("passkeys.item", { name: key.name || t("passkeys.unnamed") })}
              >
                {key.createdAt
                  ? t("passkeys.addedOn", { date: format.dateTime(key.createdAt, { dateStyle: "medium" }) })
                  : null}
              </AccountRow>
            ))}
          </AccountRows>
        ) : (
          <p className="m-0 text-sm text-muted-foreground">{t("passkeys.none")}</p>
        )}
      </AccountSection>

      {access.access && access.reason === "beta" && (
        <AccountSection id="beta" title={t("beta.heading")}>
          <p className="m-0 flex items-center gap-3 text-body" data-testid="beta-access">
            <Badge variant="success" shape="square" className="font-mono uppercase">
              {t("beta.badge")}
            </Badge>
            {t("beta.title")}
          </p>
          <p className="m-0 text-sm leading-body text-muted-foreground">{t("beta.body")}</p>
        </AccountSection>
      )}
    </main>
  );
}
