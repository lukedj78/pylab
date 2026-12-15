"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ProfileAvatar } from "@/components/account/profile-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";

/** The avatar's menu: who is signed in (name and avatar, K1), the account page (board F1), and sign out. */
export function AccountMenu({
  avatar,
  name,
  isAdmin = false,
}: {
  avatar: string | null;
  name: string;
  /** Decided on the server; the admin pages check access again. */
  isAdmin?: boolean;
}) {
  const t = useTranslations("App");
  const [leaving, setLeaving] = useState(false);
  const signOut = async () => {
    setLeaving(true);
    await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }).catch(() => null);
    window.location.assign(`/${document.documentElement.lang || "en"}`);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={t("account")} className="rounded-full">
        <ProfileAvatar avatar={avatar} name={name} px={40} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {/* The label names its group: outside one, the kit's menu throws when it opens. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel>{name}</DropdownMenuLabel>
          <DropdownMenuItem render={<Link href="/app/account" />}>
            <Icon name="user" />
            {t("account")}
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem render={<Link href="/app/admin" />}>
              <Icon name="shield-check" />
              {t("admin")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={signOut} disabled={leaving}>
            <Icon name="log-out" />
            {t("signOut")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
