"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { type CreateKeyState, createKeyAction } from "../actions";

const idle: CreateKeyState = { status: "idle" };

/** The token just made, with Copy: shown this once, never again (#8). */
function CreatedToken({ token }: { token: string }) {
  const t = useTranslations("AdminItems.keys");
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(token).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-input bg-success-soft px-3 py-2.5 text-sm"
      data-testid="author-key-token"
    >
      <Icon name="check" className="flex-none text-success" />
      <code className="min-w-0 flex-1 truncate font-mono text-foreground">{token}</code>
      <Button type="button" variant="link" size="inline" className="text-sm" onClick={copy}>
        {copied ? t("copied") : t("copy")}
      </Button>
    </div>
  );
}

/** Makes an author key: a name, Create, and the token shown once. */
export function KeyCreator() {
  const t = useTranslations("AdminItems.keys");
  const locale = useLocale();
  const [state, action, pending] = useActionState(createKeyAction, idle);
  const badName = state.status === "error" && state.reason === "name";
  return (
    <form action={action} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <Field name="name" invalid={badName}>
        <FieldLabel>{t("name")}</FieldLabel>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input
            name="name"
            required
            autoComplete="off"
            maxLength={60}
            placeholder={t("placeholder")}
            className="flex-1"
          />
          <Button type="submit" variant="brand" pending={pending}>
            {t("create")}
          </Button>
        </div>
        <FieldError>{badName ? t("nameMissing") : null}</FieldError>
      </Field>
      {state.status === "created" && (
        <>
          <CreatedToken token={state.token} />
          <p role="status" className="m-0 text-caption text-muted-foreground">
            {t("once", { name: state.name })}
          </p>
        </>
      )}
      {state.status === "error" && state.reason === "generic" && (
        <p role="alert" className="m-0 text-sm text-destructive">
          {t("failed")}
        </p>
      )}
    </form>
  );
}
