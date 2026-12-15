import { type Avatar as AvatarId, avatarOf, initialsOf } from "@pylab/contracts";
import type { CSSProperties } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import { AvatarArt } from "./avatar-art";

/**
 * A person's avatar (boards K1 to K3): the picture they chose from the set, or their initials on the kit's disc. Used
 * in the header, the menu, the account page and the picker. `px` sets the disc's size; the initials follow it.
 * Decorative (the name is always beside it, or the control that holds it has a name of its own).
 */
export function ProfileAvatar({
  avatar,
  name,
  px = 40,
  selected,
  className,
}: {
  avatar: string | null | undefined;
  name: string;
  px?: number;
  selected?: boolean;
  className?: string;
}) {
  const id: AvatarId = avatarOf(avatar);
  const style = { "--avatar-size": `${px}px`, fontSize: `${Math.round(px * 0.36)}px` } as CSSProperties;
  return (
    <Avatar style={style} selected={selected} className={cn("overflow-hidden", className)} data-avatar={id}>
      {id === "initials" ? <AvatarFallback>{initialsOf(name)}</AvatarFallback> : <AvatarArt id={id} />}
    </Avatar>
  );
}
