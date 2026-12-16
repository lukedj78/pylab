import { isRole } from "@pylab/auth/access";
import { ADMIN_USER_FILTERS, type AdminUserFilter, isSuspended, listUsers } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProfileAvatar } from "@/components/account/profile-avatar";
import { LinkButton } from "@/components/pylab/link-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { callerCan, requirePermission } from "@/lib/access";
import { cn } from "@/lib/cn";
import { AdminTitle } from "../_components/admin-skeleton";
import { lastSeen, placeLabel, ROLE_BADGE } from "./_components/place";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[]; filter?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminUsers" });
  return { title: t("title") };
}

const isFilter = (value: unknown): value is AdminUserFilter =>
  typeof value === "string" && (ADMIN_USER_FILTERS as readonly string[]).includes(value);

/**
 * J4, Users: everyone with an account, newest first: who they are, their role, where they are on their path, when they
 * were last in and whether they are suspended. A search by name or email, the filters All, Admins, Authors, Suspended;
 * each row opens the person's page (J5). On a phone the rows are cards. Permission user:list.
 */
export default async function AdminUsersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { user: ["list"] }, "/app/admin/users");
  const t = await getTranslations("AdminUsers");
  const { q, filter: rawFilter } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().slice(0, 100);
  const filter: AdminUserFilter = isFilter(rawFilter) ? rawFilter : "all";
  const [{ rows, total }, canInvite] = await Promise.all([
    listUsers(actor, { search: query, filter }),
    callerCan({ invite: ["manage"] }),
  ]);
  const now = new Date();
  const people = rows.map((row) => {
    const role = row.role && isRole(row.role) ? row.role : "user";
    const off = isSuspended(row, now);
    return {
      ...row,
      role,
      off,
      href: `/app/admin/users/${encodeURIComponent(row.id)}`,
      where: placeLabel(t, row.place, locale),
      seen: lastSeen(row.lastSeenAt, locale, t("never"), now),
    };
  });
  const hrefFor = (next: AdminUserFilter) => ({
    pathname: "/app/admin/users",
    query: { ...(query ? { q: query } : {}), ...(next === "all" ? {} : { filter: next }) },
  });
  const roleBadge = (role: string) => (
    <Badge variant={ROLE_BADGE[role] ?? "secondary"} shape="square" className="font-mono">
      {role}
    </Badge>
  );
  const statusBadge = (off: boolean) => (
    <Badge variant={off ? "destructive" : "success"} shape="square" className="font-mono">
      {off ? t("status.suspended") : t("status.active")}
    </Badge>
  );

  return (
    <>
      <AdminTitle
        aside={
          canInvite ? (
            <LinkButton href="/app/admin/invites" variant="brand" data-testid="admin-invite-user">
              <Icon name="user-plus" />
              {t("invite")}
            </LinkButton>
          ) : undefined
        }
      >
        {t("titleCount", { count: total })}
      </AdminTitle>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <form method="get" className="w-full sm:w-72">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <Input name="q" type="search" defaultValue={query} aria-label={t("search")} placeholder={t("search")} />
        </form>
        <nav aria-label={t("filters.label")} className="flex flex-wrap gap-2" data-testid="admin-user-filters">
          {ADMIN_USER_FILTERS.map((name) => (
            <LinkButton
              key={name}
              href={hrefFor(name)}
              size="sm"
              variant="secondary"
              aria-current={filter === name ? "page" : undefined}
              className={cn("rounded-pill", filter === name && "border-brand bg-selected text-selected-foreground")}
            >
              {t(`filters.${name}`)}
            </LinkButton>
          ))}
        </nav>
      </div>

      {people.length === 0 ? (
        <Card className="border-dashed">
          <Empty>
            <EmptyHeader>
              {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
              <EmptyTitle render={<h2 />}>
                {query ? t("empty.searchTitle") : filter !== "all" ? t("empty.filterTitle") : t("empty.title")}
              </EmptyTitle>
              <EmptyDescription>
                {query ? t("empty.searchBody", { query }) : filter !== "all" ? t("empty.filterBody") : t("empty.body")}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <>
          {/* A phone: one card per person (J4-phone). */}
          <ul className="m-0 mb-4 flex list-none flex-col gap-3 p-0 md:hidden" data-testid="admin-user-cards">
            {people.map((p) => (
              <li key={p.id}>
                <Card size="sm" className="relative gap-3" data-testid="admin-user-card">
                  <div className="flex items-center gap-3">
                    <ProfileAvatar avatar={p.avatar} name={p.name} px={36} />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={p.href}
                        aria-label={t("open", { name: p.name || p.email })}
                        className="font-medium text-foreground no-underline after:absolute after:inset-0 after:content-['']"
                      >
                        {p.name || p.email}
                      </Link>
                      <div className="truncate text-sm text-muted-foreground">{p.email}</div>
                    </div>
                    <Icon name="chevron-right" className="text-muted-foreground" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {roleBadge(p.role)}
                    {statusBadge(p.off)}
                  </div>
                  <div className="flex justify-between gap-3 text-sm text-muted-foreground">
                    <span>{p.where}</span>
                    <span>{p.seen}</span>
                  </div>
                </Card>
              </li>
            ))}
          </ul>

          <Card className="gap-0 overflow-x-auto p-0 max-md:hidden">
            <Table appearance="plain" data-testid="admin-users">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.user")}</TableHead>
                  <TableHead>{t("columns.role")}</TableHead>
                  <TableHead>{t("columns.where")}</TableHead>
                  <TableHead>{t("columns.lastSeen")}</TableHead>
                  <TableHead>{t("columns.status")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t("columns.open")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {people.map((p) => (
                  <TableRow
                    key={p.id}
                    data-testid="admin-user-row"
                    className="relative cursor-pointer hover:bg-accent [&>td]:align-middle"
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <ProfileAvatar avatar={p.avatar} name={p.name} px={36} />
                        <div className="min-w-0">
                          <Link
                            href={p.href}
                            className="font-medium text-foreground no-underline after:absolute after:inset-0 after:content-['']"
                          >
                            {p.name || p.email}
                          </Link>
                          <div className="text-sm text-muted-foreground">{p.email}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{roleBadge(p.role)}</TableCell>
                    <TableCell>{p.where}</TableCell>
                    <TableCell>{p.seen}</TableCell>
                    <TableCell>{statusBadge(p.off)}</TableCell>
                    <TableCell className="w-10 text-end">
                      <Icon name="chevron-right" className="text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <p className="m-0 mt-3 text-sm text-muted-foreground max-md:hidden">{t("rowHint")}</p>
        </>
      )}
    </>
  );
}
