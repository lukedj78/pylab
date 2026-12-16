"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { checkDraftAction, type DraftActionState, deleteDraftAction, publishDraftAction } from "../actions";

const idle: DraftActionState = { status: "idle" };

/**
 * A draft's buttons (#8): Check (in the sandbox), Publish (only with a green check, and only for those who may publish
 * its type) and Delete. Each says what it did, or why it could not.
 */
export function DraftActions({
  id,
  version,
  can,
}: {
  id: string;
  version: number;
  can: { check: boolean; publish: boolean; delete: boolean };
}) {
  const t = useTranslations("AdminItems.drafts");
  const locale = useLocale();
  const [checked, check, checking] = useActionState(checkDraftAction, idle);
  const [published, publish, publishing] = useActionState(publishDraftAction, idle);
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
    </>
  );
  const failed = checked.status === "error" ? checked : published.status === "error" ? published : null;
  const label = `${id} v${version}`;

  return (
    <div className="flex flex-col items-start gap-1 md:items-end">
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {can.check && (
          <form action={check}>
            {hidden}
            <Button type="submit" variant="link" size="inline" className="text-sm" disabled={checking}>
              <span aria-hidden="true">{checking ? t("checking") : t("check")}</span>
              <span className="sr-only">{`${checking ? t("checking") : t("check")}: ${label}`}</span>
            </Button>
          </form>
        )}
        {can.publish && (
          <form action={publish}>
            {hidden}
            <Button
              type="submit"
              variant="link"
              size="inline"
              className="text-sm"
              disabled={publishing}
              data-testid="draft-publish"
            >
              <span aria-hidden="true">{publishing ? t("publishing") : t("publish")}</span>
              <span className="sr-only">{`${t("publish")}: ${label}`}</span>
            </Button>
          </form>
        )}
        {can.delete && (
          <form action={deleteDraftAction}>
            {hidden}
            <Button type="submit" variant="link" size="inline" className="text-sm text-muted-foreground">
              <span aria-hidden="true">{t("delete")}</span>
              <span className="sr-only">{`${t("delete")}: ${label}`}</span>
            </Button>
          </form>
        )}
      </div>
      {failed && (
        <p role="alert" className="m-0 text-caption text-destructive">
          {t(`errors.${failed.reason}`)}
        </p>
      )}
    </div>
  );
}
