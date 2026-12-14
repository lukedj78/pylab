import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCaller: vi.fn(),
  redirect: vi.fn((arg: unknown) => {
    throw new Error(`redirect:${JSON.stringify(arg)}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(fn: T) => fn }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "it" }));
vi.mock("@/i18n/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@pylab/auth", () => ({ getCaller: mocks.getCaller }));
vi.mock("./auth", () => ({ getAuth: () => ({}) }));

import { currentCaller, requireCaller, requireLearner } from "./session";

const caller = { userId: "u1" };
beforeEach(() => vi.clearAllMocks());

describe("session", () => {
  it("returns the caller of a verified session", async () => {
    mocks.getCaller.mockResolvedValue(caller);
    expect(await currentCaller()).toBe(caller);
    expect(await requireCaller()).toBe(caller);
    expect(await requireLearner()).toEqual({ userId: "u1" });
  });

  it("treats a failing session read as signed out", async () => {
    mocks.getCaller.mockRejectedValue(new Error("db down"));
    expect(await currentCaller()).toBeNull();
  });

  it("sends a signed-out person to sign-in, back to the page after", async () => {
    mocks.getCaller.mockResolvedValue(null);
    await expect(requireCaller("/app/exam?x=1")).rejects.toThrow(
      `redirect:${JSON.stringify({ href: `/sign-in?next=${encodeURIComponent("/it/app/exam?x=1")}`, locale: "it" })}`,
    );
    await expect(requireLearner()).rejects.toThrow(`redirect:${JSON.stringify({ href: "/sign-in", locale: "it" })}`);
  });
});
