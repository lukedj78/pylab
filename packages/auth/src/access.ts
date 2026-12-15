import { createAccessControl } from "better-auth/plugins/access";

/**
 * What can be done in the admin area, by resource. `user` and `session` are the actions of Better Auth's admin plugin
 * that PyLab uses (list people, change a role, ban, see the app as someone for support, close their sessions); the
 * plugin's other actions (create, update, delete a person, set a password, impersonate an admin) are in no role, so its
 * endpoints answer 403 to everyone, and createAuth turns them away before that. `itemBank` is the item bank (read it; `author`: write items and run their reference solution against the tests in the
 * test console), `aiSpend` the AI spend page (`configure`: set the cost target per active user), `metrics` the Measures page (counts of the funnel and retention, no one's data); `invite` is the list of addresses and the invites that open sign-up; `exam`
 * `reassess` resumes the assessment of a learner's final project whose rubric is stuck (#166).
 */
export const statements = {
  user: ["list", "get", "set-role", "ban", "impersonate"],
  session: ["list", "revoke"],
  itemBank: ["read", "author"],
  aiSpend: ["read", "configure"],
  metrics: ["read"],
  invite: ["manage"],
  exam: ["reassess"],
} as const;

export const ac = createAccessControl(statements);

/**
 * The roles, stored in `user.role` (null reads as user). An editor reads the item bank and nothing else; an author
 * also writes items and runs them in the test console (PRD §Contenuti e admin); an admin does everything above. Checks go by permission, never by role name, so a new role is a line here.
 */
export const roles = {
  user: ac.newRole({}),
  editor: ac.newRole({ itemBank: ["read"] }),
  author: ac.newRole({ itemBank: ["read", "author"] }),
  admin: ac.newRole({
    user: ["list", "get", "set-role", "ban", "impersonate"],
    session: ["list", "revoke"],
    itemBank: ["read", "author"],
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
