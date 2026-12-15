"use client";

import { type Avatar, isDisplayNameLength, isUsernameFormat } from "@pylab/contracts";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { type ProfileResult, saveProfileAction } from "@/app/[locale]/app/profile/actions";
import { AuthNotice } from "@/components/pylab/auth/auth-parts";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { AvatarPicker } from "./avatar-picker";
import { ProfileAvatar } from "./profile-avatar";

type Failure = Extract<ProfileResult, { ok: false }>;

export type ProfileValues = { name: string; username: string; avatar: Avatar };

/**
 * The three fields of the profile and their rules (boards K1 and K3): the display name, the username (taken ones come
 * back with two free proposals that fill the field when pressed) and the avatar with its preview. `setup` is the first
 * sign-in step (K1): "Skip for now" and "Continue"; `edit` is the dialog on Account (K3): "Cancel" and "Save".
 * What is saved comes from the server (the same rules, checked again there); `onSaved` runs after it.
 */
export function ProfileForm({
  mode,
  initial,
  onSaved,
  onCancel,
  onSkip,
  skipping = false,
  footer,
}: {
  mode: "setup" | "edit";
  initial: ProfileValues;
  onSaved: () => void;
  /** Edit: "Cancel". */
  onCancel?: () => void;
  /** Setup: "Skip for now". */
  onSkip?: () => void;
  /** Setup: the skip is running. */
  skipping?: boolean;
  /** Under the buttons (the note of K1). */
  footer?: ReactNode;
}) {
  const t = useTranslations("Profile");
  const [name, setName] = useState(initial.name);
  const [username, setUsername] = useState(initial.username);
  const [avatar, setAvatar] = useState<Avatar>(initial.avatar);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, setPending] = useState(false);
  // After a first try, every wrong field shows at once, not only the first one found.
  const [attempted, setAttempted] = useState(false);

  const nameBad = failure?.error === "name" || ((attempted || name !== initial.name) && !isDisplayNameLength(name));
  const usernameBad =
    failure?.error === "username" ||
    failure?.error === "taken" ||
    ((attempted || username !== initial.username) && !isUsernameFormat(username.trim()));
  const busy = pending || skipping;

  async function submit() {
    if (busy) return;
    setFailure(null);
    setAttempted(true);
    if (!isDisplayNameLength(name) || !isUsernameFormat(username.trim())) return;
    setPending(true);
    const result = await saveProfileAction({ name, username: username.trim(), avatar }).catch(
      (): ProfileResult => ({ ok: false, error: "failed" }),
    );
    setPending(false);
    if (result.ok) return onSaved();
    setFailure(result);
  }

  const nameMessage = nameBad ? t(name.trim() && isDisplayNameLength(name) ? "name.unsafe" : "name.invalid") : null;
  const usernameMessage = failure?.error === "taken" ? t("username.taken") : usernameBad ? t("username.invalid") : null;
  const general = failure && !["name", "username", "taken"].includes(failure.error) ? failure.error : null;

  const fields = (
    <div className="flex flex-col gap-4 sm:flex-row">
      <Field name="name" invalid={nameBad} className="flex-1">
        <FieldLabel>{t("name.label")}</FieldLabel>
        <Input
          name="name"
          autoComplete="nickname"
          autoFocus={mode === "setup"}
          maxLength={80}
          value={name}
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
        />
        {nameMessage ? (
          <FieldError data-testid="name-error">{nameMessage}</FieldError>
        ) : (
          <FieldDescription>{t("name.hint")}</FieldDescription>
        )}
      </Field>
      <Field name="username" invalid={usernameBad} className="flex-1">
        <FieldLabel>{t("username.label")}</FieldLabel>
        <InputGroup>
          <InputGroupAddon>
            <span aria-hidden="true" className="font-mono">
              @
            </span>
          </InputGroupAddon>
          <InputGroupInput
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={40}
            className="font-mono"
            value={username}
            disabled={busy}
            onChange={(event) => setUsername(event.target.value)}
          />
        </InputGroup>
        {usernameMessage ? (
          <FieldError data-testid="username-error">
            {usernameMessage}
            {failure?.error === "taken" && failure.suggestions && failure.suggestions.length > 0 && (
              <span className="ms-1 inline-flex flex-wrap items-baseline gap-x-1">
                {t("username.try")}
                {failure.suggestions.map((suggestion, index) => (
                  <span key={suggestion}>
                    {index > 0 && ` ${t("username.or")} `}
                    <Button
                      type="button"
                      variant="link"
                      size="inline"
                      className="font-mono"
                      onClick={() => {
                        setUsername(suggestion);
                        setFailure(null);
                      }}
                    >
                      {suggestion}
                    </Button>
                  </span>
                ))}
                {"."}
              </span>
            )}
          </FieldError>
        ) : (
          <FieldDescription>{t("username.hint")}</FieldDescription>
        )}
      </Field>
    </div>
  );
  const avatarBlock = (
    <div className="flex flex-col gap-2.5">
      <span id="avatar-label" className="font-label text-sm text-foreground">
        {t("avatar.label")}
      </span>
      <div className="flex items-center gap-3.5 rounded-surface bg-accent p-3.5">
        <ProfileAvatar avatar={avatar} name={name} px={64} />
        <div className="min-w-0">
          <div className="truncate font-bold text-foreground" data-testid="preview-name">
            {name.trim() || t("name.empty")}
          </div>
          <div className="truncate font-mono text-sm text-muted-foreground">@{username.trim() || "…"}</div>
        </div>
      </div>
      <AvatarPicker
        labelledBy="avatar-label"
        value={avatar}
        name={name}
        onChange={setAvatar}
        px={mode === "setup" ? 56 : 48}
        disabled={busy}
      />
      {mode === "setup" && <p className="m-0 text-sm text-muted-foreground">{t("avatar.initialsNote")}</p>}
    </div>
  );

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {mode === "edit" ? (
        <>
          {avatarBlock}
          {fields}
        </>
      ) : (
        <>
          {fields}
          {avatarBlock}
        </>
      )}

      {general && <AuthNotice tone="error">{t(`errors.${general}`)}</AuthNotice>}

      <div className={mode === "setup" ? "flex items-center justify-between gap-3" : "flex justify-end gap-3"}>
        {mode === "setup" ? (
          <>
            <Button type="button" variant="ghost" disabled={busy} pending={skipping} onClick={onSkip}>
              {t("setup.skip")}
            </Button>
            <Button type="submit" variant="brand" disabled={skipping} pending={pending}>
              {t("setup.continue")}
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
              {t("edit.cancel")}
            </Button>
            <Button type="submit" variant="brand" pending={pending}>
              {t("edit.save")}
            </Button>
          </>
        )}
      </div>
      {footer}
    </form>
  );
}
