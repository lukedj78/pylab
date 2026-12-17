/** The refusals of packages/auth that the user page explains; anything else reads "That did not work". */
const KNOWN_ERRORS = [
  "CANNOT_CHANGE_OWN_ROLE",
  "CANNOT_BAN_YOURSELF",
  "ROOT_ADMIN",
  "CANNOT_BAN_STAFF",
  "SUSPENDED_STAFF",
] as const;

export type ErrorKey = (typeof KNOWN_ERRORS)[number] | "generic";

export const errorKey = (code: unknown): ErrorKey =>
  (KNOWN_ERRORS as readonly unknown[]).includes(code) ? (code as ErrorKey) : "generic";
