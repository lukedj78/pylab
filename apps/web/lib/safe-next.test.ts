import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps same-site paths, with query and hash", () => {
    expect(safeNext("/it/app", "/")).toBe("/it/app");
    expect(safeNext("/en/app/lesson/p1-m1-l1?x=1#top", "/")).toBe("/en/app/lesson/p1-m1-l1?x=1#top");
  });

  it("falls back for nothing, a relative path or a full URL", () => {
    expect(safeNext(null, "/home")).toBe("/home");
    expect(safeNext(undefined, "/home")).toBe("/home");
    expect(safeNext("", "/home")).toBe("/home");
    expect(safeNext("app", "/home")).toBe("/home");
    expect(safeNext("https://evil.com", "/home")).toBe("/home");
  });

  it("refuses protocol-relative URLs, backslashes and control characters", () => {
    for (const value of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/a\u007Fb", "/\u0000"]) {
      expect(safeNext(value, "/home"), JSON.stringify(value)).toBe("/home");
    }
  });
});
