"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { type CreateInviteState, createInviteAction } from "../actions";

const idle: CreateInviteState = { status: "idle" };

/** The link just made, with Copy: shown for every invite, so the admin can always pass it on by hand. */
function CreatedLink({ link }: { link: string }) {
  const t = useTranslations("AdminInvites");
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(link).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-input bg-success-soft px-3 py-2.5 text-sm"
      data-testid="invite-link"
    >
      <Icon name="check" className="flex-none text-success" />
      <code className="min-w-0 flex-1 truncate font-mono text-foreground">{link.replace(/^https?:\/\//, "")}</code>
      <Button type="button" variant="link" size="inline" className="text-sm" onClick={copy}>
        {copied ? t("copied") : t("copy")}
      </Button>
    </div>
  );
}

/**
 * I2's top: with no invite yet, the empty state, whose one action makes the first link (with no email); otherwise the
 * card with the optional email, Create invite, the link just made and the rule. One component, so the link just made
 * stays on screen when the page refreshes from empty to the list.
 */
export function InviteCreator({ empty }: { empty: boolean }) {
  const t = useTranslations("AdminInvites");
  const locale = useLocale();
  const [state, action, pending] = useActionState(createInviteAction, idle);

  if (empty && state.status !== "created") {
    return (
      <Card className="border-dashed">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <span className="font-mono">@</span>
            </EmptyMedia>
            {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
            <EmptyTitle render={<h2 />}>{t("empty.title")}</EmptyTitle>
            <EmptyDescription>{t("empty.body")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <form action={action}>
              <input type="hidden" name="locale" value={locale} />
              <Button type="submit" variant="brand" pending={pending}>
                {t("empty.submit")}
              </Button>
            </form>
          </EmptyContent>
        </Empty>
      </Card>
    );
  }

  const badEmail = state.status === "error" && state.reason === "email";
  return (
    <Card className="p-5">
      <form action={action} noValidate className="flex flex-col gap-3">
        <input type="hidden" name="locale" value={locale} />
        <p className="font-mono text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
          {t("new.eyebrow")}
        </p>
        <Field name="email" invalid={badEmail}>
          <FieldLabel>{t("new.email")}</FieldLabel>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input name="email" type="email" autoComplete="off" placeholder={t("new.placeholder")} className="flex-1" />
            <Button type="submit" variant="brand" size="lg" pending={pending}>
              {t("new.submit")}
            </Button>
          </div>
          <FieldError>{badEmail ? t("new.emailInvalid") : null}</FieldError>
        </Field>
        {state.status === "created" && (
          <>
            <CreatedLink link={state.link} />
            {state.emailed !== null && (
              <p
                role="status"
                className={`text-caption ${state.emailed ? "text-muted-foreground" : "text-destructive"}`}
              >
                {state.emailed ? t("new.sent") : t("new.notSent")}
              </p>
            )}
          </>
        )}
        {state.status === "error" && state.reason === "generic" && (
          <p role="alert" className="text-sm text-destructive">
            {t("new.failed")}
          </p>
        )}
        <p className="text-caption text-muted-foreground">{t("rule")}</p>
      </form>
    </Card>
  );
}
