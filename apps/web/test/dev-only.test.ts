import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { devToolsEnabled, requireDevTools } = await import("../lib/dev-only");

describe("the /dev guard", () => {
  it("opens the dev pages only in next dev", () => {
    expect(devToolsEnabled("development")).toBe(true);
    for (const env of ["production", "test", "", undefined]) expect(devToolsEnabled(env)).toBe(false);
  });

  it("answers 404 on a build", () => {
    expect(() => requireDevTools("production")).toThrow("NEXT_NOT_FOUND");
    expect(() => requireDevTools("development")).not.toThrow();
  });
});
