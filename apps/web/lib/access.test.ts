import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAccess: vi.fn(),
  ensureRootAdmin: vi.fn(),
  roleCan: vi.fn(),
  adminEnv: { ADMIN_EMAILS: [] as string[] },
  redirect: vi.fn((arg: unknown) => {
    throw new Error(`redirect:${JSON.stringify(arg)}`);
  }),
  forbidden: vi.fn(() => {
    throw new Error("forbidden");
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(fn: T) => fn }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ forbidden: mocks.forbidden }));
vi.mock("@/i18n/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@pylab/config", () => ({ readAdminEnv: () => mocks.adminEnv }));
vi.mock("@pylab/db", () => ({ getDb: () => ({ db: true }) }));
vi.mock("@pylab/auth", () => ({
  getAccess: mocks.getAccess,
  ensureRootAdmin: mocks.ensureRootAdmin,
  roleCan: mocks.roleCan,
}));
vi.mock("./auth", () => ({ getAuth: () => ({}) }));

import { adminAreas, callerCan, requirePermission } from "./access";

const access = (over: object = {}) => ({ caller: { userId: "u1" }, role: "admin", impersonatedBy: null, ...over });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.adminEnv.ADMIN_EMAILS = [];
  mocks.roleCan.mockImplementation((role: string | null) => role === "admin");
});

describe("callerCan", () => {
  it("asks the stored role", async () => {
    mocks.getAccess.mockResolvedValue(access());
    expect(await callerCan({ user: ["list"] })).toBe(true);
    expect(mocks.roleCan).toHaveBeenCalledWith("admin", { user: ["list"] });
  });

  it("has no role without a session, nor while seeing the app as someone else", async () => {
    mocks.getAccess.mockResolvedValue(null);
    expect(await callerCan({ user: ["list"] })).toBe(false);
    mocks.getAccess.mockResolvedValue(access({ impersonatedBy: "a1" }));
    expect(await callerCan({ user: ["list"] })).toBe(false);
  });

  it("does not look for a root admin when the role is already admin or no root admin is set", async () => {
    mocks.adminEnv.ADMIN_EMAILS = ["root@example.com"];
    mocks.getAccess.mockResolvedValue(access());
    await callerCan({ user: ["list"] });
    mocks.adminEnv.ADMIN_EMAILS = [];
    mocks.getAccess.mockResolvedValue(access({ role: "user" }));
    expect(await callerCan({ user: ["list"] })).toBe(false);
    expect(mocks.ensureRootAdmin).not.toHaveBeenCalled();
  });

  it("gives a root admin with an older session the admin role", async () => {
    mocks.adminEnv.ADMIN_EMAILS = ["root@example.com"];
    mocks.getAccess.mockResolvedValue(access({ role: "user" }));
    mocks.ensureRootAdmin.mockResolvedValue("admin");
    expect(await callerCan({ user: ["list"] })).toBe(true);
    expect(mocks.ensureRootAdmin).toHaveBeenCalledWith({ db: true }, "u1", ["root@example.com"]);
  });
});

describe("requirePermission", () => {
  it("sends a signed-out person to sign-in, back to the page", async () => {
    mocks.getAccess.mockResolvedValue(null);
    await expect(requirePermission("it", { user: ["list"] }, "/app/admin/users")).rejects.toThrow(
      "redirect:" +
        JSON.stringify({ href: { pathname: "/sign-in", query: { next: "/it/app/admin/users" } }, locale: "it" }),
    );
  });

  it("answers 403 without the permission", async () => {
    mocks.getAccess.mockResolvedValue(access({ role: "user" }));
    await expect(requirePermission("it", { user: ["list"] })).rejects.toThrow("forbidden");
  });

  it("returns the admin actor", async () => {
    mocks.getAccess.mockResolvedValue(access());
    expect(await requirePermission("it", { user: ["list"] })).toEqual({ userId: "u1", role: "admin" });
  });
});

describe("adminAreas", () => {
  it("shows each tab only to those who may open it", async () => {
    mocks.getAccess.mockResolvedValue(access());
    mocks.roleCan.mockImplementation((_r: string, p: object) => "user" in p);
    expect(await adminAreas()).toEqual({ users: true, invites: false, items: false, spend: false, metrics: false });
  });
});
