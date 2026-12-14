import { describe, expect, it } from "vitest";
import { splitLocale } from "../i18n/split-locale";

describe("splitLocale", () => {
  it("reads the locale prefix, or falls back to the default", () => {
    expect(splitLocale("/it/app/today")).toEqual({ locale: "it", path: "/app/today" });
    expect(splitLocale("/en")).toEqual({ locale: "en", path: "/" });
    expect(splitLocale("/app")).toEqual({ locale: "en", path: "/app" });
  });
});
