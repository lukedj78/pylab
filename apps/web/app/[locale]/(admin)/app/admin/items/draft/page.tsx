import { readEntry } from "@pylab/services";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { requirePermission } from "@/lib/access";
import { AdminTitle } from "../../_components/admin-skeleton";
import { DraftEditor } from "./_components/draft-editor";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ id?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminItems.editor" });
  return { title: t("title") };
}

const json = (value: unknown) => (value === null || value === undefined ? "" : JSON.stringify(value, null, 2));

/**
 * I3's editor (#8): a draft of any entry, as its two parts in JSON (what a learner may see, and the secret part: the
 * solution, the hidden tests, the right option). Opened with an id, it starts from the author's open draft of it, or
 * else from the published version (an exam or placement entry: admins only). Saving validates it as part of the release
 * its publish would make; the checks run from the list.
 */
export default async function DraftEditorPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const actor = await requirePermission(locale, { itemBank: ["author"] }, "/app/admin/items/draft");
  const t = await getTranslations("AdminItems.editor");
  const raw = (await searchParams).id;
  const id = (typeof raw === "string" ? raw : "").trim().slice(0, 100);
  const entry = id ? await readEntry({ kind: "user", userId: actor.userId, role: actor.role }, id) : null;
  const from = entry?.draft ?? entry?.published ?? null;

  return (
    <>
      <AdminTitle>{t("title")}</AdminTitle>
      <p className="mt-0 mb-4 text-sm text-muted-foreground">{t("intro")}</p>
      <form method="get" className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          name="id"
          defaultValue={id}
          aria-label={t("open")}
          placeholder={t("openPlaceholder")}
          className="sm:w-72"
        />
        <Button type="submit" variant="outline">
          {t("open")}
        </Button>
        <Link href="/app/admin/items" className="text-sm text-link underline underline-offset-[0.25em] sm:ms-auto">
          {t("back")}
        </Link>
      </form>
      {id && !from && (
        <Alert variant="primary" appearance="soft" className="mb-4" data-testid="editor-new">
          <AlertTitle>{t("new", { id })}</AlertTitle>
        </Alert>
      )}
      {entry?.draft && (
        <Alert variant="primary" appearance="soft" className="mb-4">
          <AlertTitle>{t("fromDraft", { version: entry.draft.version })}</AlertTitle>
        </Alert>
      )}
      <DraftEditor
        key={`${id} ${from?.version ?? 0}`}
        initial={{
          id: from?.id ?? id,
          type: from?.type ?? "item",
          band: from?.band ?? "",
          position: from ? String(from.position) : "",
          public: json(from?.public),
          secret: json(from?.secret),
        }}
      />
    </>
  );
}
