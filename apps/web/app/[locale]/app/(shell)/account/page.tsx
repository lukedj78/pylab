import { usernameBase } from "@pylab/contracts";
import { accessOf, getIdentity } from "@pylab/services";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { AccountRow, AccountRows, AccountSection } from "@/components/account/account-section";
import { DataActions } from "@/components/account/data-actions";
import { EditProfileDialog } from "@/components/account/edit-profile-dialog";
import { PasskeyList } from "@/components/account/passkey-list";
import { LanguageSwitch, ThemeSwitch } from "@/components/account/preference-switches";
import { ProfileAvatar } from "@/components/account/profile-avatar";
import { Badge } from "@/components/ui/badge";
import { currentAccess } from "@/lib/access";
import { displayName } from "@/lib/display-name";
import { myPasskeys } from "@/lib/passkeys";
import { requireCaller } from "@/lib/session";
import { THEME_COOKIE, themeOf } from "@/lib/theme";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Account");
  return { title: t("title") };
}

type Props = { params: Promise<{ locale: string }> };

/**
 * The account (boards F1 and K2, `/app/account`): who is signed in (avatar, name, username, email, and "Edit profile", K3), the interface's language and theme, the passkeys, and the
 * beta access, and the person's data (export and deletion, F2). In the invite-only beta access is free and whole (PRD Decisions 3): no price, plan or checkout appears
 * here, and with billing on the subscription screens are their own issue, not this page.
 */
export default async function AccountPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const caller = await requireCaller("/app/account");
  const learner = { userId: caller.userId };
  const [t, format, passkeys, access, jar, session, identity] = await Promise.all([
    getTranslations("Account"),
    getFormatter(),
    myPasskeys(caller.userId),
    accessOf(learner),
    cookies(),
    currentAccess(),
    getIdentity(learner).catch(() => null),
  ]);
  const name = identity?.name ?? displayName(caller);
  // An admin seeing the app as the person (support) reads the page but changes nothing (packages/auth refuses it too).
  const readOnly = Boolean(session?.impersonatedBy);
  return (
    <main className="mx-auto flex max-w-[672px] flex-col gap-4 px-(--page-gutter) py-10 max-md:py-6">
      <h1 className="m-0 font-heading text-heading-lg">{t("title")}</h1>

      <AccountSection id="profile" title={t("profile.heading")}>
        <div className="flex flex-wrap items-center gap-4" data-testid="account-profile">
          <ProfileAvatar avatar={identity?.avatar ?? null} name={name} px={72} />
          <div className="min-w-0 flex-1 basis-40">
            <div className="truncate font-heading text-heading-sm font-bold" data-testid="account-name">
              {name || "—"}
            </div>
            {identity?.username && (
              <div className="truncate font-mono text-sm text-muted-foreground" data-testid="account-username">
                @{identity.username}
              </div>
            )}
            <div className="break-all text-sm text-muted-foreground" data-testid="account-email">
              {caller.email}
            </div>
          </div>
          {!readOnly && (
            <EditProfileDialog
              initial={{
                name,
                username: identity?.username ?? usernameBase(caller.email),
                avatar: identity?.avatar ?? "initials",
              }}
            />
          )}
        </div>
        <AccountRows>
          <AccountRow label={t("profile.language")}>
            <LanguageSwitch />
          </AccountRow>
          <AccountRow label={t("profile.theme")}>
            <ThemeSwitch initial={themeOf(jar.get(THEME_COOKIE)?.value)} />
          </AccountRow>
        </AccountRows>
      </AccountSection>

      <AccountSection id="sign-in" title={t("passkeys.heading")}>
        <PasskeyList
          readOnly={readOnly}
          passkeys={passkeys.map((key) => ({
            id: key.id,
            label: t("passkeys.item", { name: key.name || t("passkeys.unnamed") }),
            added: key.createdAt
              ? t("passkeys.addedOn", { date: format.dateTime(key.createdAt, { dateStyle: "medium" }) })
              : null,
          }))}
        />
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

      <AccountSection id="data" title={t("data.heading")}>
        {readOnly ? <p className="m-0 text-sm text-muted-foreground">{t("data.errors.forbidden")}</p> : <DataActions />}
      </AccountSection>
    </main>
  );
}
