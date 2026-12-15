"use client";

import { AVATARS, type Avatar } from "@pylab/contracts";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ProfileAvatar } from "./profile-avatar";

/**
 * The avatar choice (boards K1, K3): the initials first, then the fixed set, as one group of radio buttons. One stop
 * for Tab (the chosen one); the arrow keys move the choice, as in any radio group. The picture beside it changes at once.
 */
export function AvatarPicker({
  value,
  name,
  onChange,
  px = 56,
  disabled = false,
  labelledBy,
}: {
  value: Avatar;
  /** The name the initials are drawn from. */
  name: string;
  onChange: (next: Avatar) => void;
  px?: number;
  disabled?: boolean;
  /** The id of the visible label that names the group. */
  labelledBy?: string;
}) {
  const t = useTranslations("Profile");
  const group = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const edge = { Home: 0, End: AVATARS.length - 1 }[event.key];
    if (!step && edge === undefined) return;
    event.preventDefault();
    const next = step ? AVATARS[(AVATARS.indexOf(value) + step + AVATARS.length) % AVATARS.length] : AVATARS[edge ?? 0];
    if (!next) return;
    onChange(next);
    group.current?.querySelector<HTMLElement>(`[data-avatar-option="${next}"]`)?.focus();
  }

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={labelledBy ? undefined : t("avatar.choose")}
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className="flex flex-wrap gap-3.5 p-1"
      data-testid="avatar-picker"
    >
      {AVATARS.map((id) => (
        <Button
          key={id}
          type="button"
          variant="ghost"
          role="radio"
          aria-checked={id === value}
          aria-label={t(`avatar.names.${id}`)}
          tabIndex={id === value ? 0 : -1}
          disabled={disabled}
          data-avatar-option={id}
          onClick={() => onChange(id)}
          className="h-auto min-h-0 flex-none rounded-full p-0 hover:no-underline"
        >
          <ProfileAvatar avatar={id} name={name} px={px} selected={id === value} />
        </Button>
      ))}
    </div>
  );
}
