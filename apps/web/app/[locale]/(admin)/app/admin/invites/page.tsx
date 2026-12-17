import type { InviteStatus } from "@pylab/db";
import { listInvites } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/access";
import { inviteLink } from "@/lib/invite-link";
import { AdminTitle } from "../_components/admin-skeleton";
import { CopyLinkButton } from "./_components/copy-link";
import { InviteCreator } from "./_components/create-invite";
import { revokeInviteAction } from "./actions";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminInvites" });
  return { title: t("title") };
}

const STATUS_BADGE: Record<InviteStatus, BadgeVariant> = {
  active: "info",
  used: "success",
  expired: "secondary",
  revoked: "secondary",
};

function RevokeForm({ id, locale, label, email }: { id: string; locale: string; label: string; email: string }) {
  return (
    <form action={revokeInviteAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="link" size="inline" className="text-sm text-muted-foreground">
        <span aria-hidden="true">{label}</span>
        <span className="sr-only">{`${label}: ${email}`}</span>
      </Button>
    </form>
  );
}

/** I2, Invites: make a one-time link (valid 14 days), and the list of links made, with their state. */
export default async function AdminInvitesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { invite: ["manage"] }, "/app/admin/invites");
  const t = await getTranslations("AdminInvites");
  const invites = await listInvites(actor);
  // The link of each pending invite, built here: it exists only in the page of an admin.
  const links = new Map<string, string>(
    await Promise.all(
      invites.filter((i) => i.status === "active").map(async (i) => [i.id, await inviteLink(locale, i.code)] as const),
    ),
  );
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });

  return (
    <>
      <AdminTitle>{t("title")}</AdminTitle>
      <div className="flex flex-col gap-4">
        <InviteCreator />
        {invites.length > 0 && (
          <Card className="hidden gap-0 overflow-x-auto p-0 sm:flex">
            <Table appearance="plain" data-testid="invites">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.email")}</TableHead>
                  <TableHead>{t("columns.created")}</TableHead>
                  <TableHead>{t("columns.expires")}</TableHead>
                  <TableHead>{t("columns.status")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t("columns.actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invites.map((invite) => (
                  <TableRow key={invite.id} data-testid="invite-row">
                    <TableCell className="text-foreground">{invite.usedByEmail ?? invite.note ?? "—"}</TableCell>
                    <TableCell>{date.format(invite.createdAt)}</TableCell>
                    <TableCell>{date.format(invite.expiresAt)}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE[invite.status]} shape="square" className="font-mono">
                        {t(`status.${invite.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end">
                      {invite.status === "active" && (
                        <span className="inline-flex items-center gap-4">
                          <CopyLinkButton link={links.get(invite.id) ?? ""} email={invite.note ?? ""} />
                          <RevokeForm id={invite.id} locale={locale} label={t("revoke")} email={invite.note ?? ""} />
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
        {invites.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-3 p-0 sm:hidden" data-testid="invite-cards">
            {invites.map((invite) => (
              <li key={invite.id}>
                <Card className="gap-3 p-4" data-testid="invite-card">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-foreground">{invite.usedByEmail ?? invite.note ?? "—"}</span>
                    <Badge variant={STATUS_BADGE[invite.status]} shape="square" className="font-mono">
                      {t(`status.${invite.status}`)}
                    </Badge>
                  </div>
                  <dl className="m-0 grid grid-cols-2 gap-x-4 text-caption text-muted-foreground">
                    <dt>{t("columns.created")}</dt>
                    <dd className="m-0 text-end">{date.format(invite.createdAt)}</dd>
                    <dt>{t("columns.expires")}</dt>
                    <dd className="m-0 text-end">{date.format(invite.expiresAt)}</dd>
                  </dl>
                  {invite.status === "active" && (
                    <div className="flex items-center gap-4">
                      <CopyLinkButton link={links.get(invite.id) ?? ""} email={invite.note ?? ""} />
                      <RevokeForm id={invite.id} locale={locale} label={t("revoke")} email={invite.note ?? ""} />
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
