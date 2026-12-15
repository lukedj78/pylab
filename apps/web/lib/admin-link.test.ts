import { describe, expect, it } from "vitest";
import { canOpenAdmin } from "./admin-link";

describe("canOpenAdmin", () => {
  it("is true when any admin section is open to the caller", () => {
    expect(canOpenAdmin({ users: false, invites: false, items: true, spend: false })).toBe(true);
  });
  it("is false for a learner or when the role could not be read", () => {
    expect(canOpenAdmin({ users: false, invites: false, items: false, spend: false })).toBe(false);
    expect(canOpenAdmin(null)).toBe(false);
  });
});
