"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { type DraftFields, type SaveDraftState, saveDraftAction } from "../../actions";

const idle: SaveDraftState = { status: "idle" };
const TYPES = ["item", "exam_item", "placement_item", "exam_form", "lesson", "module", "objective", "mistake"] as const;
const BANDS = ["P1", "P2", "P3", "P4", "P5"] as const;

/** The editor's form: the entry's id, type, band and place, then its two parts in JSON. Save makes or updates a draft. */
export function DraftEditor({ initial: start }: { initial: DraftFields }) {
  const t = useTranslations("AdminItems.editor");
  const types = useTranslations("AdminItems.drafts.types");
  const locale = useLocale();
  const [state, action, pending] = useActionState(saveDraftAction, idle);
  // After a refused save the form shows what was sent, not the page's starting values.
  const initial = state.status === "error" ? state.fields : start;

  return (
    <Card className="gap-4" data-testid="draft-editor">
      <form key={state.status === "error" ? state.attempt : 0} action={action} className="flex flex-col gap-4">
        <input type="hidden" name="locale" value={locale} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field name="id">
            <FieldLabel>{t("fields.id")}</FieldLabel>
            <Input name="id" required defaultValue={initial.id} autoComplete="off" className="font-mono" />
          </Field>
          <Field name="type">
            <FieldLabel>{t("fields.type")}</FieldLabel>
            <NativeSelect name="type" defaultValue={initial.type} className="w-full">
              {TYPES.map((type) => (
                <NativeSelectOption key={type} value={type}>
                  {types(type)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field name="band">
            <FieldLabel>{t("fields.band")}</FieldLabel>
            <NativeSelect name="band" defaultValue={initial.band} className="w-full">
              <NativeSelectOption value="">{t("noBand")}</NativeSelectOption>
              {BANDS.map((band) => (
                <NativeSelectOption key={band} value={band}>
                  {band}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field name="position">
            <FieldLabel>{t("fields.position")}</FieldLabel>
            <Input name="position" inputMode="numeric" defaultValue={initial.position} autoComplete="off" />
          </Field>
        </div>
        <Field name="public">
          <FieldLabel>{t("fields.public")}</FieldLabel>
          <FieldDescription>{t("publicHelp")}</FieldDescription>
          <Textarea name="public" variant="code" rows={16} spellCheck={false} defaultValue={initial.public} />
        </Field>
        <Field name="secret">
          <FieldLabel>{t("fields.secret")}</FieldLabel>
          <FieldDescription>{t("secretHelp")}</FieldDescription>
          <Textarea name="secret" variant="code" rows={10} spellCheck={false} defaultValue={initial.secret} />
        </Field>
        {state.status === "error" && (
          <Alert variant="destructive" appearance="soft" live data-testid="editor-problems">
            <AlertTitle>
              {state.reason === "json"
                ? t("badJson", { part: state.problems[0] === "secret" ? "secret" : "public" })
                : state.reason === "invalid"
                  ? t("invalid", { count: state.problems.length })
                  : t("failed")}
            </AlertTitle>
            {state.reason === "invalid" && (
              <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0 font-mono text-caption">
                {state.problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="brand" pending={pending}>
            {t("save")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
