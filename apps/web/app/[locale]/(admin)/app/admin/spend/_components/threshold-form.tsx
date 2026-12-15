"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { setThresholdAction, type ThresholdState } from "../actions";

const idle: ThresholdState = { status: "idle" };

/** I4: the AI cost target per active user per month, in dollars. Shown only to who may configure it. */
export function ThresholdForm({ value }: { value: number }) {
  const t = useTranslations("AdminSpend.threshold");
  const locale = useLocale();
  const [state, action, pending] = useActionState(setThresholdAction, idle);
  const [text, setText] = useState(String(value));
  const invalid = state.status === "error" && state.reason === "invalid";
  return (
    <form action={action} noValidate className="flex flex-col gap-2" data-testid="spend-threshold-form">
      <input type="hidden" name="locale" value={locale} />
      <Field name="threshold" invalid={invalid}>
        <FieldLabel>{t("label")}</FieldLabel>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input
            name="threshold"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="flex-1 sm:max-w-40"
          />
          <Button type="submit" variant="brand" pending={pending}>
            {t("save")}
          </Button>
        </div>
        <FieldError>{invalid ? t("invalid") : null}</FieldError>
      </Field>
      {state.status === "saved" && (
        <p role="status" className="m-0 text-caption text-muted-foreground">
          {t("saved")}
        </p>
      )}
      {state.status === "error" && state.reason === "generic" && (
        <p role="alert" className="m-0 text-sm text-destructive">
          {t("failed")}
        </p>
      )}
    </form>
  );
}
