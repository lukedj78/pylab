import { describe, expect, it } from "vitest";
import { APPLY_THEME_SCRIPT, THEME_COOKIE, themeOf } from "./theme";

describe("the theme choice", () => {
  it("reads light and dark, and anything else as the system's", () => {
    expect(themeOf("light")).toBe("light");
    expect(themeOf("dark")).toBe("dark");
    expect(themeOf("system")).toBe("system");
    expect(themeOf(undefined)).toBe("system");
    expect(themeOf("<script>")).toBe("system");
  });

  it("the head script reads the same cookie", () => {
    expect(APPLY_THEME_SCRIPT).toContain(`${THEME_COOKIE}=(light|dark)`);
  });
});
