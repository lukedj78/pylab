import { createAccessControl } from "better-auth/plugins/access";

/**
 * What can be done in the admin area, by resource. `user` and `session` are the actions of Better Auth's admin plugin
 * that PyLab uses (list people, change a role, ban, see the app as someone for support, close their sessions); the
 * plugin's other actions (create, update, delete a person, set a password, impersonate an admin) are in no role, so its
 * endpoints answer 403 to everyone, and createAuth turns them away before that. `itemBank` is the item bank (read it and its drafts; `author`: write drafts, run their checks, run a reference solution
 * in the test console and publish practice content; `publish-exam`: publish exam and placement items, #8), `authorKey` the
 * author API keys (create and revoke them, #8), `aiSpend` the AI spend page (`configure`: set the cost target per active user), `metrics` the Measures page (counts of the funnel and retention, no one's data); `invite` is the list of addresses and the invites that open sign-up; `exam`
 * `reassess` resumes the assessment of a learner's final project whose rubric is stuck (#166).
 */
export const statements = {
  user: ["list", "get", "set-role", "ban", "impersonate"],
  session: ["list", "revoke"],
  itemBank: ["read", "author", "publish-exam"],
  authorKey: ["manage"],
  aiSpend: ["read", "configure"],
  metrics: ["read"],
  invite: ["manage"],
  exam: ["reassess"],
} as const;

export const ac = createAccessControl(statements);

/**
 * The roles, stored in `user.role` (null reads as user). An editor reads the item bank and nothing else; an author
 * also writes drafts, checks them and publishes practice content (PRD §Contenuti e admin); only an admin publishes exam
 * and placement items and manages the author API keys, and an admin does everything above. Checks go by permission, never by role name, so a new role is a line here.
 */
export const roles = {
  user: ac.newRole({}),
  editor: ac.newRole({ itemBank: ["read"] }),
  author: ac.newRole({ itemBank: ["read", "author"] }),
  admin: ac.newRole({
    user: ["list", "get", "set-role", "ban", "impersonate"],
    session: ["list", "revoke"],
    itemBank: ["read", "author", "publish-exam"],
    authorKey: ["manage"],
    aiSpend: ["read", "configure"],
    metrics: ["read"],
    invite: ["manage"],
    exam: ["reassess"],
  }),
};

export type Role = keyof typeof roles;
export const ROLES = Object.keys(roles) as Role[];
export const DEFAULT_ROLE: Role = "user";

/** Some actions on some resources, e.g. `{ itemBank: ["read"] }`: all of them must be allowed. */
export type Permissions = { [R in keyof typeof statements]?: (typeof statements)[R][number][] };

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as string[]).includes(value);
}

/**
 * Whether a stored role allows every permission asked. The plugin stores several roles as "a,b": any one of them is
 * enough. An unknown or empty role is a plain user, who may do none of this.
 */
export function roleCan(role: string | null | undefined, permissions: Permissions): boolean {
  if (Object.keys(permissions).length === 0) return false;
  const names = (role || DEFAULT_ROLE).split(",").map((r) => r.trim());
  return names.some((name) => isRole(name) && roles[name].authorize(permissions).success);
}

/** Whether an email is one of the root admins' (ADMIN_EMAILS, already lower-cased), compared without case. */
export function isRootAdminEmail(email: string | null | undefined, rootAdmins: readonly string[]): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return rootAdmins.some((admin) => admin.trim().toLowerCase() === normalized);
}
