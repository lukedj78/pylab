import { getDb } from "@pylab/db";
import { listAuthorKeys, listDrafts, listItemBank, referenceSolution } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { callerCan, requirePermission } from "@/lib/access";
import { AdminTitle } from "../_components/admin-skeleton";
import { RecordCard, RecordCards } from "../_components/record-cards";
import { AuthorKeys } from "./_components/author-keys";
import { ContentCheck } from "./_components/content-check";
import { Drafts } from "./_components/drafts";
import { TestConsole } from "./_components/test-console";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string | string[];
    band?: string | string[];
    failing?: string | string[];
    item?: string | string[];
    draft?: string | string[];
  }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminItems" });
  return { title: t("title") };
}

// "Check everything" runs about a thousand programs on the trusted Python function: give the action room.
export const maxDuration = 300;

/** Rows shown at once: the console stays near the list; a search narrows it. */
const PAGE = 25;
const REPO = "https://github.com/lukedj78/pylab";
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "").trim().slice(0, 100);

/**
 * I3, Items: the practice item bank and the open drafts. Editors read both. Authors also write drafts (the editor),
 * check them in the sandbox and publish practice content (#8), run a published item's reference solution in the
 * console, and "Check everything", the content checks on the published release (#7, on the trusted runner). Only an
 * admin publishes exam and placement items, and makes or revokes the author API keys.
 */
export default async function AdminItemsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { itemBank: ["read"] }, "/app/admin/items");
  const t = await getTranslations("AdminItems");
  const sp = await searchParams;
  const query = one(sp.q);
  const chosen = one(sp.item);
  const band = one(sp.band);
  const failingOnly = one(sp.failing) === "1";
  const lang = locale === "it" ? "it" : "en";
  const saved = one(sp.draft);
  const [{ rows, total, matching, bands, checkedAt }, drafts, canRun, canKeys] = await Promise.all([
    listItemBank(actor, { search: query, band, failingOnly, db: getDb() }),
    listDrafts(actor),
    callerCan({ itemBank: ["author"] }),
    callerCan({ authorKey: ["manage"] }),
  ]);
  const keys = canKeys ? await listAuthorKeys(actor) : [];
  const selected = rows.find((row) => row.id === chosen);
  const solution = canRun && selected?.runnable ? await referenceSolution(actor, selected.id) : null;
  const filters = {
    ...(query ? { q: query } : {}),
    ...(band ? { band } : {}),
    ...(failingOnly ? { failing: "1" } : {}),
  };

  return (
    <>
      <AdminTitle
        aside={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            {canRun && (
              <LinkButton href="/app/admin/items/draft" variant="outline" data-testid="new-draft">
                {t("newDraft")}
              </LinkButton>
            )}
          </div>
        }
      >
        {t("titleCount", { count: total })}
      </AdminTitle>
      <p className="mt-0 mb-4 text-sm text-muted-foreground">{t("note")}</p>
      {saved && (
        <Alert variant="success" appearance="soft" live className="mb-4" data-testid="draft-saved">
          <AlertTitle>{t("drafts.saved", { id: saved })}</AlertTitle>
        </Alert>
      )}
      <Drafts drafts={drafts} lang={lang} />
      {canRun && <ContentCheck />}

      <form method="get" className="mb-4 flex flex-wrap items-center gap-2" data-testid="items-filters">
        {selected && <input type="hidden" name="item" value={selected.id} />}
        <Input
          name="q"
          type="search"
          defaultValue={query}
          aria-label={t("search")}
          placeholder={t("search")}
          className="w-full sm:w-56"
        />
        <NativeSelect name="band" defaultValue={band} aria-label={t("filters.band")}>
          <NativeSelectOption value="">{t("filters.allBands")}</NativeSelectOption>
          {bands.map((b) => (
            <NativeSelectOption key={b} value={b}>
              {b}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect name="failing" defaultValue={failingOnly ? "1" : ""} aria-label={t("filters.status")}>
          <NativeSelectOption value="">{t("filters.allStatus")}</NativeSelectOption>
          <NativeSelectOption value="1">{t("filters.failing")}</NativeSelectOption>
        </NativeSelect>
        <Button type="submit" variant="outline">
          {t("filters.apply")}
        </Button>
      </form>
      <p className="mt-0 mb-4 text-xs text-muted-foreground" data-testid="items-checked">
        {checkedAt ? t("filters.checkedAt", { date: checkedAt.toISOString().slice(0, 10) }) : t("filters.neverChecked")}
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="min-w-0">
          {rows.length === 0 ? (
            <Card className="border-dashed" data-testid="items-empty">
              <Empty>
                <EmptyHeader>
                  {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
                  <EmptyTitle render={<h2 />}>{t("empty.title")}</EmptyTitle>
                  <EmptyDescription>
                    {failingOnly && !checkedAt
                      ? t("empty.noCheck")
                      : query && !band && !failingOnly
                        ? t("empty.body", { query })
                        : t("empty.filtered")}
                  </EmptyDescription>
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
                                query: { ...filters, item: row.id },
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
                        <TableCell>
                          {row.runnable ? t("testCount", { count: row.tests }) : "—"}
                          {row.failing && (
                            <Badge variant="destructive" shape="square" className="ms-2">
                              {t("filters.failingBadge")}
                            </Badge>
                          )}
                        </TableCell>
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
                                query: { ...filters, item: row.id },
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
                      {
                        label: t("columns.tests"),
                        value: (
                          <>
                            {row.runnable ? t("testCount", { count: row.tests }) : "—"}
                            {row.failing && (
                              <Badge variant="destructive" shape="square" className="ms-2">
                                {t("filters.failingBadge")}
                              </Badge>
                            )}
                          </>
                        ),
                      },
                    ]}
                  />
                ))}
              </RecordCards>
            </>
          )}
          {rows.length > PAGE && (
            <p className="mt-0 mb-4 text-sm text-muted-foreground">
              {t("truncated", { shown: PAGE, count: matching })}
            </p>
          )}
        </div>
        <div className="min-w-0 lg:sticky lg:top-4">
          {canRun && selected?.runnable ? (
            <TestConsole
              itemId={selected.id}
              solution={solution}
              repoUrl={`${REPO}/search?type=code&q=${encodeURIComponent(`"${selected.id}"`)}`}
            />
          ) : canRun && rows.length > 0 ? (
            <p className="m-0 text-sm text-muted-foreground">{t("pick")}</p>
          ) : null}
        </div>
      </div>
      {canKeys && <AuthorKeys keys={keys} locale={locale} />}
    </>
  );
}
