"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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

/** The avatar's menu: who is signed in, the account page (board F1), and sign out. */
export function AccountMenu({ initials, name }: { initials: string; name: string }) {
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
        <Avatar size="control">
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {/* The label names its group: outside one, the kit's menu throws when it opens. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel>{name}</DropdownMenuLabel>
          <DropdownMenuItem render={<Link href="/app/account" />}>
            <Icon name="user" />
            {t("account")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={signOut} disabled={leaving}>
            <Icon name="log-out" />
            {t("signOut")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
