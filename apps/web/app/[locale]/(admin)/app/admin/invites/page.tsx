import type { InviteStatus } from "@pylab/db";
import { listInvites } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/access";
import { AdminTitle } from "../_components/admin-skeleton";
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

/** I2, Invites: make a one-time link (valid 14 days), and the list of links made, with their state. */
export default async function AdminInvitesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { invite: ["manage"] }, "/app/admin/invites");
  const t = await getTranslations("AdminInvites");
  const invites = await listInvites(actor);
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });

  return (
    <>
      <AdminTitle>{t("title")}</AdminTitle>
      <div className="flex flex-col gap-4">
        <InviteCreator empty={invites.length === 0} />
        {invites.length > 0 && (
          <Card className="gap-0 overflow-x-auto p-0">
            <Table appearance="plain" data-testid="invites">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.email")}</TableHead>
                  <TableHead>{t("columns.created")}</TableHead>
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
                    <TableCell>
                      <Badge variant={STATUS_BADGE[invite.status]} shape="square" className="font-mono">
                        {t(`status.${invite.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end">
                      {invite.status === "active" && (
                        <form action={revokeInviteAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={invite.id} />
                          <Button type="submit" variant="link" size="inline" className="text-sm text-muted-foreground">
                            {t("revoke")}
                          </Button>
                        </form>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </>
  );
}
