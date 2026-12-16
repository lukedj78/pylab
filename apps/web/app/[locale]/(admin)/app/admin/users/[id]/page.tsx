import { isRole, isRootAdminEmail, type Role, roleCan } from "@pylab/auth/access";
import { readAdminEnv } from "@pylab/config";
import { getAdminUser } from "@pylab/services";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { ProfileAvatar } from "@/components/account/profile-avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { requirePermission } from "@/lib/access";
import { AdminCrumb } from "../../_components/admin-shell";
import { lastSeen, placeLabel } from "../_components/place";
import { ReassessExam } from "./_components/reassess-exam";
import { RevokeSessions } from "./_components/revoke-sessions";
import { RoleStatusForm } from "./_components/role-status-form";

// "Resume the exam's assessment" asks the assessor after the response (#166), within this limit (../actions.ts).
export const maxDuration = 300;

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminUsers" });
  return { title: t("title") };
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-border-muted py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 text-end text-foreground">{children}</dd>
    </div>
  );
}

function Section({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  return (
    <Card className="gap-0" data-testid={testId}>
      <h2 className="m-0 mb-2 font-mono text-[11px] font-medium tracking-[1.1px] text-muted-foreground uppercase">
        {title}
      </h2>
      <dl className="m-0">{children}</dl>
    </Card>
  );
}

/**
 * J5, a person's page: profile and sign-in (joined, last seen, passkeys, open sessions with "End all"), where they are
 * on their path, and their role and state, changed with Cancel and Save. What they did is shown as counts and places,
 * never their code, exam answers or tutor messages (services getAdminUser). Permission user:get.
 */
export default async function AdminUserPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const back = `/app/admin/users/${encodeURIComponent(id)}`;
  const actor = await requirePermission(locale, { user: ["get"] }, back);
  const person = await getAdminUser(actor, id);
  if (!person) notFound();
  const t = await getTranslations("AdminUsers");
  const role: Role = person.role && isRole(person.role) ? person.role : "user";
  const self = person.id === actor.userId;
  const rootAdmin = isRootAdminEmail(person.email, readAdminEnv().ADMIN_EMAILS);
  const canRevoke = roleCan(actor.role, { session: ["revoke"] });
  const canReassess = roleCan(actor.role, { exam: ["reassess"] });
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
  const name = person.name || person.email;

  return (
    <div className="flex flex-col gap-5" data-testid="admin-user-page">
      <AdminCrumb label={name} />
      <Link
        href="/app/admin/users"
        className="flex w-fit items-center gap-1.5 text-sm font-medium no-underline"
        data-testid="admin-user-back"
      >
        <Icon name="arrow-left" />
        {t("detail.back")}
      </Link>

      <Card className="flex-row items-center gap-4">
        <ProfileAvatar avatar={person.avatar} name={person.name} px={64} />
        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-heading-sm font-bold text-foreground [overflow-wrap:anywhere]">{name}</h1>
          {person.username && <div className="font-mono text-sm text-muted-foreground">@{person.username}</div>}
          <div className="truncate text-sm text-muted-foreground">{person.email}</div>
        </div>
        <Badge
          variant={person.suspended ? "destructive" : "success"}
          shape="square"
          className="shrink-0 self-start font-mono sm:self-center"
          data-testid="admin-user-status"
        >
          {person.suspended ? t("status.suspended") : t("status.active")}
        </Badge>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Section title={t("detail.profile")} testId="admin-user-access">
            <Line label={t("detail.joined")}>{date.format(person.createdAt)}</Line>
            <Line label={t("detail.lastSeen")}>{lastSeen(person.lastSeenAt, locale, t("never"))}</Line>
            <Line label={t("detail.passkeys")}>
              {person.passkeys.count === 0
                ? t("detail.passkeysNone")
                : [String(person.passkeys.count), ...person.passkeys.names].join(" · ")}
            </Line>
            <Line label={t("detail.sessions")}>
              <span className="inline-flex items-center gap-2">
                <span data-testid="admin-user-sessions">{person.openSessions}</span>
                {canRevoke && !self && person.openSessions > 0 && (
                  <RevokeSessions userId={person.id} email={person.email} />
                )}
              </span>
            </Line>
          </Section>

          <Section title={t("detail.path")} testId="admin-user-path">
            <Line label={t("detail.level")}>{person.path.band ?? t("detail.levelNone")}</Line>
            <Line label={t("detail.where")}>{placeLabel(t, person.path.place, locale, true)}</Line>
            <Line label={t("detail.solved")}>{person.path.solved}</Line>
            <Line label={t("detail.lastPractice")}>{lastSeen(person.path.lastPracticeAt, locale, t("never"))}</Line>
          </Section>

          {canReassess && !self && (
            <Card className="gap-3">
              <h2 className="m-0 font-mono text-[11px] font-medium tracking-[1.1px] text-muted-foreground uppercase">
                {t("detail.exam")}
              </h2>
              <p className="m-0 text-sm text-muted-foreground">{t("detail.examBody")}</p>
              <ReassessExam userId={person.id} email={person.email} />
            </Card>
          )}
        </div>

        <RoleStatusForm
          user={{ id: person.id, role, suspended: person.suspended }}
          locked={self ? "self" : rootAdmin ? "root" : null}
        />
      </div>
    </div>
  );
}
