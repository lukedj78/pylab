import { isSafeDisplayName } from "@pylab/auth";
import {
  AVATARS,
  type Avatar,
  avatarOf,
  cleanDisplayName,
  DEFAULT_AVATAR,
  DISPLAY_NAME_MAX,
  isDisplayNameLength,
  isUsernameFormat,
  nameFromEmail,
  usernameBase,
  usernameCandidates,
} from "@pylab/contracts";
import { type Db, getDb, identityRepository } from "@pylab/db";
import type { Learner } from "./learner.ts";

/**
 * The learner's name, username and avatar (boards K1 to K3): who the app greets, what the menu shows and what an admin
 * of the beta sees. The display name is the account's own `name`, so the emails use it too. Images are never stored:
 * an avatar is one of a fixed set drawn by the app (AVATARS) or the initials.
 */

/** The profile as the screens read it. */
export type Identity = {
  name: string;
  email: string;
  /** Null for an account made before the profile existed, until the person picks one. */
  username: string | null;
  avatar: Avatar;
  /** True once "Your profile" was finished or skipped: it is shown on a first sign-in only. */
  completed: boolean;
};

/** What the person typed on K1 or K3. */
export type IdentityInput = { name: string; username: string; avatar: string };

export type IdentityField = "name" | "username" | "avatar";
export type SaveIdentityResult =
  | { ok: true; identity: Identity }
  // "taken" comes with two names that are free (K1, error state).
  | { ok: false; error: IdentityField | "taken" | "missing"; suggestions?: string[] };

/** How many free names a taken username comes back with. */
const SUGGESTIONS = 2;

/**
 * A display name made from an address: the first word before the @, with the letters a name may hold (no digits or
 * symbols), at most 40 characters; "Learner" when nothing is left. It always passes the rules of saveIdentity, so
 * "Continue" on the suggested name works and so does editing it later.
 */
export function suggestedName(email: string): string {
  const letters = nameFromEmail(email).replace(/[^\p{L}\p{M}'’-]/gu, "");
  const name = [...letters].slice(0, DISPLAY_NAME_MAX).join("");
  return isSafeDisplayName(name) && isDisplayNameLength(name) ? name : "Learner";
}

export async function getIdentity(learner: Learner, db: Db = getDb()): Promise<Identity | null> {
  const row = await identityRepository.get(db, learner.userId);
  if (!row) return null;
  return {
    name: row.name.trim() || suggestedName(row.email),
    email: row.email,
    username: row.username,
    avatar: avatarOf(row.avatar),
    completed: row.profileCompletedAt !== null,
  };
}

/** The first `count` of these names that nobody else has, in order. */
async function freeNames(db: Db, learner: Learner, names: readonly string[], count: number): Promise<string[]> {
  const taken = await identityRepository.taken(db, names, learner.userId);
  return names.filter((name) => !taken.has(name.toLowerCase())).slice(0, count);
}

/**
 * K1 and K3: checks the three fields and saves them. The display name has 1 to 40 characters, no spaces at the ends and
 * a plain name's letters (it is printed in emails: see isSafeDisplayName); the username 3 to 20 letters, digits or
 * underscores, unique whatever the letter case (a taken one comes back with two free proposals, `luca_py` and `luca2`);
 * the avatar is one of AVATARS. The first save, from K1, also ends the step, so it is not shown again.
 */
export async function saveIdentity(
  learner: Learner,
  input: IdentityInput,
  db: Db = getDb(),
): Promise<SaveIdentityResult> {
  const name = cleanDisplayName(String(input.name ?? ""));
  const username = String(input.username ?? "").trim();
  const avatar = String(input.avatar ?? "");
  if (!isDisplayNameLength(name) || !isSafeDisplayName(name)) return { ok: false, error: "name" };
  if (!isUsernameFormat(username)) return { ok: false, error: "username" };
  if (!(AVATARS as readonly string[]).includes(avatar)) return { ok: false, error: "avatar" };

  const refused = async (): Promise<SaveIdentityResult> => ({
    ok: false,
    error: "taken",
    suggestions: await freeNames(db, learner, usernameCandidates(username), SUGGESTIONS),
  });
  if ((await identityRepository.taken(db, [username], learner.userId)).size > 0) return refused();
  const saved = await identityRepository.save(db, learner.userId, {
    name,
    username,
    avatar: avatar === DEFAULT_AVATAR ? null : avatar,
    complete: true,
  });
  if (saved === "taken") return refused();
  if (saved === "missing") return { ok: false, error: "missing" };
  const identity = await getIdentity(learner, db);
  return identity ? { ok: true, identity } : { ok: false, error: "missing" };
}

/**
 * K1 "Skip for now": the name from the part of the address before the @ (kept when the account already has a valid
 * one), a username made from it and made unique, the initials as avatar. Ends the step. Does nothing for a person who
 * already finished or skipped it, so a second call (a double click, a reload) changes nothing.
 */
export async function skipIdentityStep(learner: Learner, db: Db = getDb()): Promise<Identity | null> {
  const current = await identityRepository.get(db, learner.userId);
  if (!current) return null;
  if (current.profileCompletedAt) return getIdentity(learner, db);
  // A name the account already has stays when it keeps to the rules (one typed at sign-up); else the address gives one.
  const kept = cleanDisplayName(current.name);
  const name = isDisplayNameLength(kept) && isSafeDisplayName(kept) ? kept : suggestedName(current.email);
  const base = usernameBase(current.email);
  // The address's own name first, then its variants (luca, luca_py, luca2, ...); a random ending if all are taken.
  let username: string | null = current.username;
  for (let attempt = 0; attempt < 4 && !username; attempt++) {
    const pool = attempt === 0 ? [base, ...usernameCandidates(base, 30)] : [`${base.slice(0, 15)}_${randomDigits()}`];
    const [free] = await freeNames(db, learner, pool, 1);
    if (!free) continue;
    // Someone may take it between the check and the save: then the next attempt looks again.
    const saved = await identityRepository.save(db, learner.userId, {
      name,
      username: free,
      avatar: current.avatar,
      complete: true,
    });
    if (saved !== "taken") username = free;
  }
  // Never leave the step open: with no name found (a near-impossible run of collisions), the person picks one in Account.
  if (!username)
    await identityRepository.save(db, learner.userId, { name, username: null, avatar: current.avatar, complete: true });
  return getIdentity(learner, db);
}

const randomDigits = () => String(Math.floor(1000 + Math.random() * 9000));
