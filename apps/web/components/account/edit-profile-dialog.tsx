"use client";

import type { Avatar } from "@pylab/contracts";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useRouter } from "@/i18n/navigation";
import { ProfileForm } from "./profile-form";

/**
 * Board K3, "Edit profile": a dialog over the account page with the same three fields and rules as K1, "Cancel" and
 * "Save". Saving closes it and refreshes the page, so the header, the menu and the account block show the change.
 */
export function EditProfileDialog({ initial }: { initial: { name: string; username: string; avatar: Avatar } }) {
  const t = useTranslations("Profile");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // A new key on every opening: the form starts again from what is saved, not from an abandoned edit.
  const [opened, setOpened] = useState(0);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setOpened((n) => n + 1);
        setOpen(next);
      }}
    >
      <Button type="button" variant="outline" onClick={() => setOpen(true)} data-testid="edit-profile">
        <Icon name="pencil" />
        {t("edit.open")}
      </Button>
      <DialogContent
        closeLabel={t("edit.close")}
        className="sm:w-[min(560px,calc(100%-2rem))]"
        data-testid="edit-profile-dialog"
      >
        <DialogHeader>
          <DialogTitle>{t("edit.title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("edit.description")}</DialogDescription>
        </DialogHeader>
        <ProfileForm
          key={opened}
          mode="edit"
          initial={initial}
          onCancel={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
