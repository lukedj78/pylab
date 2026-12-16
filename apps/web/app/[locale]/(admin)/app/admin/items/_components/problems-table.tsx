"use client";

import { CONTENT_CHECKS, type ContentCheckName } from "@pylab/services/content-checks";
import { useTranslations } from "next-intl";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const known = new Set<string>(CONTENT_CHECKS);

export type Problem = { id: string; check: string; detail: string };

/** What the content checks found, by id and check (#7, #8): never code, tests or output. */
export function ProblemsTable({ problems }: { problems: readonly Problem[] }) {
  const t = useTranslations("AdminItems.check");
  return (
    <div className="overflow-x-auto">
      <Table appearance="plain">
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.id")}</TableHead>
            <TableHead>{t("columns.check")}</TableHead>
            <TableHead>{t("columns.detail")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {problems.map((problem) => (
            <TableRow key={`${problem.id} ${problem.check} ${problem.detail}`} data-testid="content-check-problem">
              <TableCell className="font-mono text-foreground">{problem.id}</TableCell>
              <TableCell>
                {known.has(problem.check) ? t(`checks.${problem.check as ContentCheckName}`) : problem.check}
              </TableCell>
              <TableCell className="font-mono text-muted-foreground">{problem.detail}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
