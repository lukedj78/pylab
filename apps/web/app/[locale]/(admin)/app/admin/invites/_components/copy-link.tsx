"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Copies a pending invite's link, to pass on by hand (#9). The link only reaches the page of an admin. */
export function CopyLinkButton({ link, email }: { link: string; email: string }) {
  const t = useTranslations("AdminInvites");
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <Button
      type="button"
      variant="link"
      size="inline"
      className="text-sm"
      onClick={copy}
      data-testid="invite-copy"
      aria-label={`${copied ? t("copied") : t("copyLink")}: ${email}`}
    >
      {copied ? t("copied") : t("copyLink")}
    </Button>
  );
}
