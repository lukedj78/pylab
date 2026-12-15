"use client";

import type { Avatar } from "@pylab/contracts";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { skipProfileAction } from "@/app/[locale]/app/profile/actions";
import { AuthNotice } from "@/components/pylab/auth/auth-parts";
import { ProfileForm } from "./profile-form";

/**
 * Board K1, "Step 1 of 2 · Your profile": after the first sign-in, before the passkey offer (A5). "Continue" saves the
 * three fields; "Skip for now" takes the name from the address and the initials as the avatar. Either way the person
 * goes on to Today, where the passkey is offered, and does not see this step again.
 */
export function ProfileStep({ initial }: { initial: { name: string; username: string; avatar: Avatar } }) {
  const t = useTranslations("Profile");
  const locale = useLocale();
  const [skipping, setSkipping] = useState(false);
  const [failed, setFailed] = useState(false);

  // A full load, not a client navigation: the router cache holds the visit that was sent here from Today, and Today would
  // stay blank until it were refreshed. Once per account, so the cost is nothing.
  const done = () => window.location.assign(`/${locale}/app`);

  async function skip() {
    setSkipping(true);
    setFailed(false);
    const result = await skipProfileAction().catch(() => ({ ok: false as const }));
    if (result.ok) return done();
    setSkipping(false);
    setFailed(true);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <p className="m-0 font-mono text-caption font-label uppercase tracking-[0.1em] text-muted-foreground">
          {t("setup.step")}
        </p>
        <h1 className="m-0 font-heading text-heading">{t("setup.title")}</h1>
        <p className="m-0 text-body text-muted-foreground">{t("setup.body")}</p>
      </div>
      {failed && <AuthNotice tone="error">{t("errors.failed")}</AuthNotice>}
      <ProfileForm
        mode="setup"
        initial={initial}
        onSaved={done}
        onSkip={skip}
        skipping={skipping}
        footer={<p className="m-0 text-caption text-muted-foreground">{t("setup.note")}</p>}
      />
    </div>
  );
}
