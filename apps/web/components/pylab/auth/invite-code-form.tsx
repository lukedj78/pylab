"use client";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";

/** The code in what was pasted: the last part of an invite link (…/invite/CODE), or the code alone. */
export function inviteCodeFrom(value: string): string | null {
  const trimmed = value.trim();
  const fromLink = trimmed.match(/\/invite\/([^/?#\s]+)/)?.[1];
  const code = (fromLink ?? trimmed).replace(/[\s-]/g, "");
  return /^[A-Za-z0-9]{6,64}$/.test(code) ? code.toUpperCase() : null;
}

export function InviteCodeForm() {
  const t = useTranslations("Invite");
  const router = useRouter();
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = inviteCodeFrom(value);
    setInvalid(!code);
    if (code) router.push(`/invite/${code}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Field name="invite" invalid={invalid}>
        <FieldLabel>{t("enter.label")}</FieldLabel>
        <Input
          name="invite"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={t("enter.placeholder")}
        />
        <FieldError>{invalid ? t("enter.invalid") : null}</FieldError>
      </Field>
      <Button type="submit" variant="brand" size="lg" className="w-full">
        {t("enter.submit")}
      </Button>
    </form>
  );
}
