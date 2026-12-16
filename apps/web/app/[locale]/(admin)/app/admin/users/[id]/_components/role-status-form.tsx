"use client";

import type { Role } from "@pylab/auth/access";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AuthNotice } from "@/components/pylab/auth/auth-parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { type ErrorKey, errorKey } from "./errors";

/** The roles J5 offers; an editor's page also shows Editor, so the person's role is always one of the choices. */
const OFFERED: Role[] = ["user", "author", "admin"];

/**
 * J5, "Role and status": the role (User, Author, Admin) and whether the account is active, saved together with Save and
 * put back with Cancel. The server decides: Better Auth's admin plugin checks the permission, packages/auth refuses
 * one's own role or suspension, a root admin's role and suspending an admin or an editor, and records every change
 * with the state before and after. The role changes first, so "make them a user and suspend them" is one save.
 */
export function RoleStatusForm({
  user,
  locked,
}: {
  user: { id: string; role: Role; suspended: boolean };
  /** self: the admin's own account; root: an admin set in ADMIN_EMAILS. Nothing can be changed here. */
  locked: "self" | "root" | null;
}) {
  const t = useTranslations("AdminUsers");
  const router = useRouter();
  const [role, setRole] = useState<Role>(user.role);
  const [active, setActive] = useState(!user.suspended);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [saved, setSaved] = useState(false);
  const roles = OFFERED.includes(user.role) ? OFFERED : [...OFFERED.slice(0, 2), user.role, "admin" as Role];
  const changed = role !== user.role || active === user.suspended;
  const disabled = locked !== null || pending;

  function reset() {
    setRole(user.role);
    setActive(!user.suspended);
    setError(null);
    setSaved(false);
  }

  async function save() {
    setPending(true);
    setError(null);
    setSaved(false);
    if (role !== user.role) {
      const { error: failed } = await authClient.admin.setRole({ userId: user.id, role });
      if (failed) {
        setPending(false);
        return setError(errorKey(failed.code));
      }
    }
    if (active === user.suspended) {
      const { error: failed } = active
        ? await authClient.admin.unbanUser({ userId: user.id })
        : await authClient.admin.banUser({ userId: user.id });
      if (failed) {
        setPending(false);
        setError(errorKey(failed.code));
        // The role may have changed already: show the page as it is now.
        return router.refresh();
      }
    }
    setPending(false);
    setSaved(true);
    router.refresh();
  }

  return (
    <Card className="gap-4 self-start" data-testid="admin-user-form">
      <h2 className="m-0 font-mono text-[11px] font-medium tracking-[1.1px] text-muted-foreground uppercase">
        {t("detail.roleAndStatus")}
      </h2>
      {locked && (
        <p className="m-0 text-sm text-muted-foreground" data-testid="admin-user-locked">
          {t(locked === "self" ? "detail.self" : "detail.rootAdmin")}
        </p>
      )}
      <RadioGroup
        value={role}
        onValueChange={(value) => typeof value === "string" && setRole(value as Role)}
        aria-label={t("detail.roleLabel")}
        disabled={disabled}
        className="gap-2"
      >
        {roles.map((r) => (
          <Label
            key={r}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-(--radius-surface) border border-halo bg-card px-4 py-3",
              role === r && "border-brand bg-selected",
              disabled && "cursor-not-allowed opacity-60",
            )}
            data-testid={`admin-role-${r}`}
          >
            <RadioGroupItem value={r} disabled={disabled} className="mt-1" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-label">{t(`roles.${r}.title`)}</span>
              <span className="text-sm text-muted-foreground">{t(`roles.${r}.body`)}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>

      <Field
        orientation="horizontal"
        disabled={disabled}
        className="items-center justify-between gap-3 rounded-(--radius-surface) border border-border-muted px-4 py-3"
      >
        <span className="flex min-w-0 flex-col">
          <FieldLabel>{t("detail.active")}</FieldLabel>
          <span className="text-sm text-muted-foreground">{t("detail.activeBody")}</span>
        </span>
        <Switch
          checked={active}
          onCheckedChange={(next: boolean) => setActive(next)}
          tone="success"
          disabled={disabled}
          data-testid="admin-user-active"
        />
      </Field>
      {!active && !user.suspended && (role === "admin" || role === "editor") && (
        <p className="m-0 text-sm text-muted-foreground">{t("detail.staffNote")}</p>
      )}

      {error && <AuthNotice tone="error">{t(`errors.${error}`)}</AuthNotice>}
      {saved && !changed && <AuthNotice tone="success">{t("detail.saved")}</AuthNotice>}

      <div className="flex justify-end gap-2.5">
        <Button variant="secondary" onClick={reset} disabled={disabled || (!changed && !error)}>
          {t("detail.cancel")}
        </Button>
        <Button variant="brand" pending={pending} disabled={locked !== null || !changed} onClick={save}>
          {t("detail.save")}
        </Button>
      </div>
    </Card>
  );
}
