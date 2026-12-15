/**
 * The learner's identity in the app (boards K1 to K3): a display name, a username and an avatar. Pure rules shared by
 * the screens (live hints) and the services (the check that counts); nothing here reads a database.
 */

/** The avatars a person can pick, in the order the screens draw them. `initials` is the person's own, drawn from the name. */
export const AVATARS = [
  "initials",
  "rings",
  "brackets",
  "triangle",
  "bars",
  "dots",
  "diamond",
  "wave",
  "moons",
] as const;
export type Avatar = (typeof AVATARS)[number];

/** The avatar a person has until they pick one. */
export const DEFAULT_AVATAR: Avatar = "initials";

/** The avatar kept in the database: null reads as the initials, and so does anything this version does not know. */
export function avatarOf(stored: string | null | undefined): Avatar {
  return (AVATARS as readonly string[]).includes(stored ?? "") ? (stored as Avatar) : DEFAULT_AVATAR;
}

export const DISPLAY_NAME_MIN = 1;
export const DISPLAY_NAME_MAX = 40;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/;

/** The display name as it is stored: no spaces at either end. */
export const cleanDisplayName = (name: string): string => name.trim();

/** Whether a (cleaned) display name has a fitting length: 1 to 40 characters. */
export function isDisplayNameLength(name: string): boolean {
  const length = [...cleanDisplayName(name)].length;
  return length >= DISPLAY_NAME_MIN && length <= DISPLAY_NAME_MAX;
}

/** Whether a username is well formed: 3 to 20 characters, letters, digits and underscores. */
export function isUsernameFormat(username: string): boolean {
  return username.length >= USERNAME_MIN && username.length <= USERNAME_MAX && USERNAME_PATTERN.test(username);
}

/** "Luca" for luca.rossi@…: the first word of the address before the @, with a capital. Empty when there is none. */
export function nameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  const first = local.split(/[._+-]+/).find(Boolean) ?? "";
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : "";
}

/** The letters the initials avatar shows: the first letter of the first two words, capitalised; "?" for no name. */
export function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => [...part][0]?.toUpperCase())
      .join("") || "?"
  );
}

/**
 * A username made of what a person typed or of their address: only letters, digits and underscores, never shorter
 * than 3 or longer than 20 characters. `luca.rossi@x.it` gives `luca_rossi`; an address of two letters gets `user`
 * to fill it out.
 */
export function usernameBase(source: string): string {
  const local = source.split("@")[0] ?? "";
  const plain = local
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, USERNAME_MAX);
  return plain.length >= USERNAME_MIN ? plain : `${plain}user`.slice(0, USERNAME_MAX);
}

/**
 * The names to try after a taken one, best first: `luca_py`, `luca2`, `luca3`, `luca_py2`... Each one fits the length
 * rules (the base is cut to make room for the ending). The caller keeps the first ones that are free.
 */
export function usernameCandidates(taken: string, count = 12): string[] {
  const base = usernameBase(taken).toLowerCase();
  const out: string[] = [];
  const add = (ending: string) => {
    const name = `${base.slice(0, USERNAME_MAX - ending.length)}${ending}`;
    if (isUsernameFormat(name) && name !== base && !out.includes(name)) out.push(name);
  };
  add("_py");
  for (let n = 2; out.length < count && n < 100; n++) {
    add(String(n));
    if (out.length < count) add(`_py${n}`);
  }
  return out.slice(0, count);
}
