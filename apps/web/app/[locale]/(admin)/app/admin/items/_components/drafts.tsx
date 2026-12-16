import type { DraftState, DraftSummary } from "@pylab/services";
import { getTranslations } from "next-intl/server";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RecordCard, RecordCards } from "../../_components/record-cards";
import { DraftActions } from "./draft-actions";
import { ProblemsTable } from "./problems-table";

const STATE_BADGE: Record<DraftState, BadgeVariant> = {
  unchecked: "secondary",
  ok: "success",
  problems: "destructive",
  changed: "warning",
  stale: "warning",
};

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/**
 * I3's drafts (#8): every open draft, who wrote it (a person or an author key) and what its last check said, with
 * Check, Publish and Delete for those who may. The problems of a failed check are listed by id and check below.
 */
export async function Drafts({ drafts, lang }: { drafts: DraftSummary[]; lang: "en" | "it" }) {
  const t = await getTranslations("AdminItems.drafts");
  const failing = drafts.filter((draft) => draft.problems.length > 0);
  const titleOf = (draft: DraftSummary) => draft.title?.[lang] ?? "—";
  const authorOf = (draft: DraftSummary) =>
    draft.author.kind === "key"
      ? t("byKey", { name: draft.author.name })
      : draft.author.mine
        ? t("you")
        : draft.author.name;
  const state = (draft: DraftSummary) => (
    <Badge variant={STATE_BADGE[draft.state]} data-testid="draft-state" data-state={draft.state}>
      {t(`states.${draft.state}`)}
    </Badge>
  );

  return (
    <section className="mb-4" data-testid="drafts" aria-labelledby="drafts-title">
      <h2 id="drafts-title" className={`${eyebrow} mb-2`}>
        {t("eyebrow", { count: drafts.length })}
      </h2>
      {drafts.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">{t("none")}</p>
      ) : (
        <>
          <Card className="gap-0 overflow-x-auto p-0 max-md:hidden">
            <Table appearance="plain">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.id")}</TableHead>
                  <TableHead>{t("columns.title")}</TableHead>
                  <TableHead>{t("columns.type")}</TableHead>
                  <TableHead>{t("columns.author")}</TableHead>
                  <TableHead>{t("columns.state")}</TableHead>
                  <TableHead className="text-end">{t("columns.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drafts.map((draft) => (
                  <TableRow
                    key={`${draft.id} ${draft.version}`}
                    data-testid="draft-row"
                    className="[&>td]:align-middle"
                  >
                    <TableCell className="font-mono text-foreground whitespace-nowrap">{`${draft.id} v${draft.version}`}</TableCell>
                    <TableCell className="text-foreground">{titleOf(draft)}</TableCell>
                    <TableCell>{t(`types.${draft.type}`)}</TableCell>
                    <TableCell>{authorOf(draft)}</TableCell>
                    <TableCell>{state(draft)}</TableCell>
                    <TableCell className="text-end">
                      <DraftActions id={draft.id} version={draft.version} can={draft.can} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <RecordCards data-testid="drafts-cards">
            {drafts.map((draft) => (
              <RecordCard
                key={`${draft.id} ${draft.version}`}
                data-testid="draft-card"
                lines={[
                  { label: t("columns.id"), mono: true, value: `${draft.id} v${draft.version}` },
                  { label: t("columns.title"), value: titleOf(draft) },
                  { label: t("columns.type"), value: t(`types.${draft.type}`) },
                  { label: t("columns.author"), value: authorOf(draft) },
                  { label: t("columns.state"), value: state(draft) },
                  {
                    label: t("columns.actions"),
                    value: <DraftActions id={draft.id} version={draft.version} can={draft.can} />,
                  },
                ]}
              />
            ))}
          </RecordCards>
          {failing.map((draft) => (
            <Card key={`${draft.id} ${draft.version}`} className="mt-3 gap-2" data-testid="draft-problems">
              <p className={eyebrow}>{t("problemsOf", { id: `${draft.id} v${draft.version}` })}</p>
              <ProblemsTable problems={draft.problems} />
            </Card>
          ))}
        </>
      )}
    </section>
  );
}
