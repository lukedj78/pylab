import { isRole, roleCan } from "@pylab/auth/access";
import { type AdminUserRow, listUsers } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/access";
import { AdminTitle } from "../_components/admin-skeleton";
import { UserActions } from "./_components/user-actions";

// "Resume the exam's assessment" asks the assessor after the response (#166), within this limit (actions.ts).
export const maxDuration = 300;

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string | string[] }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminUsers" });
  return { title: t("title") };
}

const ROLE_BADGE: Record<string, BadgeVariant> = { admin: "violet", author: "info", editor: "info", user: "secondary" };

/** Days between two dates, by the calendar in the page's time (the server's: close enough for "today, yesterday"). */
function lastSeen(date: Date | null, locale: string, never: string): string {
  if (!date) return never;
  const day = 24 * 60 * 60 * 1000;
  const start = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((start(new Date()) - start(date)) / day);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (days < 7) return rtf.format(-days, "day");
  if (days < 60) return rtf.format(-Math.floor(days / 7), "week");
  return rtf.format(-Math.floor(days / 30), "month");
}

const suspended = (row: AdminUserRow) => row.banned && (!row.banExpires || row.banExpires > new Date());

/**
 * I1, Users: everyone with an account, newest first, with their role, where they are in the path, when they were last
 * in and whether they are suspended; a search by email or name, and the actions on each person. Permission user:list.
 */
export default async function AdminUsersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { user: ["list"] }, "/app/admin/users");
  const t = await getTranslations("AdminUsers");
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().slice(0, 100);
  const { rows, total } = await listUsers(actor, { search: query });

  return (
    <>
      <AdminTitle
        aside={
          <form method="get" className="w-full sm:w-56">
            <Input name="q" type="search" defaultValue={query} aria-label={t("search")} placeholder={t("search")} />
          </form>
        }
      >
        {t("titleCount", { count: total })}
      </AdminTitle>

      {rows.length === 0 ? (
        <Card className="border-dashed">
          <Empty>
            <EmptyHeader>
              {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
              <EmptyTitle render={<h2 />}>{query ? t("empty.searchTitle") : t("empty.title")}</EmptyTitle>
              <EmptyDescription>{query ? t("empty.searchBody", { query }) : t("empty.body")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <Card className="gap-0 overflow-x-auto p-0">
          <Table appearance="plain" data-testid="admin-users">
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.email")}</TableHead>
                <TableHead>{t("columns.role")}</TableHead>
                <TableHead className="max-sm:hidden">{t("columns.where")}</TableHead>
                <TableHead className="max-sm:hidden">{t("columns.lastSeen")}</TableHead>
                <TableHead>{t("columns.status")}</TableHead>
                <TableHead>
                  <span className="sr-only">{t("columns.actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const role = row.role && isRole(row.role) ? row.role : "user";
                const off = suspended(row);
                return (
                  <TableRow key={row.id} data-testid="admin-user-row" className="[&>td]:align-middle">
                    <TableCell className="text-foreground">{row.email}</TableCell>
                    <TableCell>
                      <Badge variant={ROLE_BADGE[role] ?? "secondary"} shape="square" className="font-mono">
                        {role}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-sm:hidden">—</TableCell>
                    <TableCell className="max-sm:hidden">{lastSeen(row.lastSeenAt, locale, t("never"))}</TableCell>
                    <TableCell>
                      <Badge variant={off ? "destructive" : "success"} shape="square" className="font-mono">
                        {off ? t("status.suspended") : t("status.active")}
                      </Badge>
                    </TableCell>
                    <TableCell className="w-10 text-end">
                      <UserActions
                        user={{ id: row.id, email: row.email, role, banned: off, self: row.id === actor.userId }}
                        canReassess={roleCan(actor.role, { exam: ["reassess"] })}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
