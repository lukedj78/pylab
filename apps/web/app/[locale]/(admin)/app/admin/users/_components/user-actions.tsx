"use client";

import { ROLES, type Role } from "@pylab/auth/access";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { AuthNotice } from "@/components/pylab/auth/auth-parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { reassessExamAction } from "../actions";

type Action = "role" | "revoke" | "ban" | "unban" | "reassess";

const KNOWN_ERRORS = ["CANNOT_CHANGE_OWN_ROLE", "ROOT_ADMIN", "CANNOT_BAN_STAFF"] as const;
type ErrorKey = (typeof KNOWN_ERRORS)[number] | "generic";
const errorKey = (code: unknown): ErrorKey =>
  (KNOWN_ERRORS as readonly unknown[]).includes(code) ? (code as ErrorKey) : "generic";

export type UserActionsRow = { id: string; email: string; role: Role; banned: boolean; self: boolean };

/**
 * The actions on one person: change the role, sign them out everywhere, suspend or reactivate. Each asks first. The
 * server decides: the admin plugin checks the caller's permission, packages/auth refuses what may not be done (one's
 * own role, a root admin, staff) and records every action that goes through. "Resume the exam's assessment" (#166,
 * permission exam:reassess) asks again the review of a final project that is stuck, and says what it found.
 */
export function UserActions({ user, canReassess = false }: { user: UserActionsRow; canReassess?: boolean }) {
  const t = useTranslations("AdminUsers");
  const locale = useLocale();
  const [notice, setNotice] = useState<"resumed" | "none" | "running" | null>(null);
  const router = useRouter();
  const [open, setOpen] = useState<Action | null>(null);
  const [role, setRole] = useState<Role>(user.role);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);

  if (user.self) return null;

  function show(action: Action) {
    setError(null);
    setNotice(null);
    setRole(user.role);
    setOpen(action);
  }

  async function confirm() {
    if (!open) return;
    setPending(true);
    setError(null);
    if (open === "reassess") {
      const result = await reassessExamAction({ userId: user.id, locale }).catch(() => ({ ok: false as const }));
      setPending(false);
      if (!result.ok) return setError("generic");
      setNotice(result.outcome);
      return;
    }
    const call = {
      role: () => authClient.admin.setRole({ userId: user.id, role }),
      revoke: () => authClient.admin.revokeUserSessions({ userId: user.id }),
      ban: () => authClient.admin.banUser({ userId: user.id }),
      unban: () => authClient.admin.unbanUser({ userId: user.id }),
    }[open];
    const { error: failed } = await call();
    setPending(false);
    if (failed) {
      setError(errorKey(failed.code));
      return;
    }
    setOpen(null);
    router.refresh();
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger variant="ghost" size="icon-sm" aria-label={t("actions.menu", { email: user.email })}>
          <Icon name="more-horizontal" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem onClick={() => show("role")}>{t("actions.role")}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => show("revoke")}>{t("actions.revoke")}</DropdownMenuItem>
          {canReassess ? (
            <DropdownMenuItem onClick={() => show("reassess")} data-testid="admin-reassess-exam">
              {t("actions.reassess")}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          {user.banned ? (
            <DropdownMenuItem onClick={() => show("unban")}>{t("actions.unban")}</DropdownMenuItem>
          ) : (
            <DropdownMenuItem className="text-destructive" onClick={() => show("ban")}>
              {t("actions.ban")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={open !== null} onOpenChange={(next: boolean) => !next && setOpen(null)}>
        {open && (
          <DialogContent closeLabel={t("cancel")}>
            <DialogHeader>
              <DialogTitle>{t(`dialogs.${open}.title`, { email: user.email })}</DialogTitle>
              <DialogDescription>{t(`dialogs.${open}.body`)}</DialogDescription>
            </DialogHeader>
            {open === "role" && (
              <Field name="role">
                <FieldLabel>{t("columns.role")}</FieldLabel>
                <NativeSelect value={role} onChange={(event) => setRole(event.target.value as Role)}>
                  {ROLES.map((r) => (
                    <NativeSelectOption key={r} value={r}>
                      {t(`roles.${r}`)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            )}
            {error && <AuthNotice tone="error">{t(`errors.${error}`)}</AuthNotice>}
            {notice === "resumed" && <AuthNotice tone="success">{t("reassess.resumed")}</AuthNotice>}
            {notice && notice !== "resumed" ? (
              <p className="m-0 text-sm text-muted-foreground" role="status">
                {t(`reassess.${notice}`)}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="cancel" onClick={() => setOpen(null)}>
                {t("cancel")}
              </Button>
              <Button
                variant={open === "ban" ? "destructive" : "brand"}
                pending={pending}
                disabled={(open === "role" && role === user.role) || (open === "reassess" && notice !== null)}
                onClick={confirm}
              >
                {t(`dialogs.${open}.confirm`)}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
