import { beforeEach, describe, expect, it, vi } from "vitest";

const areas = vi.fn();
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("../lib/access", () => ({ adminAreas: () => areas() }));

const { devToolsAllowed, requireDevTools } = await import("../lib/dev-only");

const NONE = { users: false, invites: false, items: false, spend: false, metrics: false };

describe("the /dev guard", () => {
  beforeEach(() => areas.mockReset());

  it("opens the dev pages to everyone in next dev, and only to an admin on a build", () => {
    expect(devToolsAllowed("development", false)).toBe(true);
    expect(devToolsAllowed("production", true)).toBe(true);
    for (const env of ["production", "test", "", undefined]) expect(devToolsAllowed(env, false)).toBe(false);
  });

  it("never reads the session in next dev", async () => {
    await expect(requireDevTools("development")).resolves.toBeUndefined();
    expect(areas).not.toHaveBeenCalled();
  });

  it("lets an admin in on a build", async () => {
    areas.mockResolvedValue({ ...NONE, users: true });
    await expect(requireDevTools("production")).resolves.toBeUndefined();
  });

  it("answers 404 on a build to a learner and to a visitor with no session", async () => {
    // adminAreas() is all false both for a session without admin rights and for no session at all.
    areas.mockResolvedValue(NONE);
    await expect(requireDevTools("production")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(areas).toHaveBeenCalledOnce();
  });
});
