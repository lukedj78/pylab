import { listItemBank } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { callerCan, requirePermission } from "@/lib/access";
import { AdminTitle } from "../_components/admin-skeleton";
import { RecordCard, RecordCards } from "../_components/record-cards";
import { TestConsole } from "./_components/test-console";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[]; item?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminItems" });
  return { title: t("title") };
}

/** Rows shown at once: the console stays near the list; a search narrows it. */
const PAGE = 25;
const REPO = "https://github.com/lukedj78/pylab";
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "").trim().slice(0, 100);

/**
 * I3, Items: the practice item bank, read-only (items are written in the repository, a batch per pull request), and for
 * authors a console that runs the reference solution of the chosen item against its tests in the server sandbox.
 * Editors see the list; the console needs itemBank:author.
 */
export default async function AdminItemsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { itemBank: ["read"] }, "/app/admin/items");
  const t = await getTranslations("AdminItems");
  const sp = await searchParams;
  const query = one(sp.q);
  const chosen = one(sp.item);
  const lang = locale === "it" ? "it" : "en";
  const { rows, total, matching } = await listItemBank(actor, { search: query });
  const canRun = await callerCan({ itemBank: ["author"] });
  const selected = rows.find((row) => row.id === chosen);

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
      <p className="mt-0 mb-4 text-sm text-muted-foreground">{t("note")}</p>

      {rows.length === 0 ? (
        <Card className="border-dashed" data-testid="items-empty">
          <Empty>
            <EmptyHeader>
              {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
              <EmptyTitle render={<h2 />}>{t("empty.title")}</EmptyTitle>
              <EmptyDescription>{t("empty.body", { query })}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <>
          <Card className="mb-4 gap-0 overflow-x-auto p-0 max-md:hidden">
            <Table appearance="plain" data-testid="admin-items">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.id")}</TableHead>
                  <TableHead>{t("columns.title")}</TableHead>
                  <TableHead>{t("columns.level")}</TableHead>
                  <TableHead className="max-sm:hidden">{t("columns.kind")}</TableHead>
                  <TableHead>{t("columns.tests")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.slice(0, PAGE).map((row) => (
                  <TableRow
                    key={row.id}
                    data-testid="admin-item-row"
                    data-selected={row.id === selected?.id || undefined}
                    className="[&>td]:align-middle data-selected:bg-brand-soft"
                  >
                    <TableCell className="font-mono text-foreground">
                      {canRun && row.runnable ? (
                        <Link
                          href={{
                            pathname: "/app/admin/items",
                            query: { ...(query ? { q: query } : {}), item: row.id },
                          }}
                          className="text-link underline underline-offset-[0.25em]"
                        >
                          {row.id}
                        </Link>
                      ) : (
                        row.id
                      )}
                    </TableCell>
                    <TableCell className="text-foreground">{row.title[lang]}</TableCell>
                    <TableCell>
                      <Badge variant="info" shape="square" className="font-mono">
                        {row.band}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-sm:hidden">{t(`kinds.${row.kind}`)}</TableCell>
                    <TableCell>{row.runnable ? t("testCount", { count: row.tests }) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <RecordCards data-testid="admin-items-cards">
            {rows.slice(0, PAGE).map((row) => (
              <RecordCard
                key={row.id}
                data-testid="admin-item-card"
                lines={[
                  {
                    label: t("columns.id"),
                    mono: true,
                    value:
                      canRun && row.runnable ? (
                        <Link
                          href={{
                            pathname: "/app/admin/items",
                            query: { ...(query ? { q: query } : {}), item: row.id },
                          }}
                          className="text-link underline underline-offset-[0.25em]"
                        >
                          {row.id}
                        </Link>
                      ) : (
                        row.id
                      ),
                  },
                  { label: t("columns.title"), value: row.title[lang] },
                  {
                    label: t("columns.level"),
                    value: (
                      <Badge variant="info" shape="square" className="font-mono">
                        {row.band}
                      </Badge>
                    ),
                  },
                  { label: t("columns.kind"), value: t(`kinds.${row.kind}`) },
                  { label: t("columns.tests"), value: row.runnable ? t("testCount", { count: row.tests }) : "—" },
                ]}
              />
            ))}
          </RecordCards>
        </>
      )}
      {rows.length > PAGE && (
        <p className="mt-0 mb-4 text-sm text-muted-foreground">{t("truncated", { shown: PAGE, count: matching })}</p>
      )}

      {canRun && selected?.runnable ? (
        <TestConsole
          itemId={selected.id}
          repoUrl={`${REPO}/search?type=code&q=${encodeURIComponent(`"${selected.id}"`)}`}
        />
      ) : canRun && rows.length > 0 ? (
        <p className="m-0 text-sm text-muted-foreground">{t("pick")}</p>
      ) : null}
    </>
  );
}
