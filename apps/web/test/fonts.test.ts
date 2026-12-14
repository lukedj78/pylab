import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../scripts/font-aliases.mjs", import.meta.url));

describe("the font aliases (issue #49)", () => {
  it("app/pylab-fonts.css is what scripts/font-aliases.mjs writes", () => {
    expect(() => execFileSync(process.execPath, [script, "--check"], { stdio: "pipe" })).not.toThrow();
  });

  it("declares the theme's two families and no Fontsource '… Variable' name", async () => {
    const { render } = await import("../scripts/font-aliases.mjs");
    const css: string = render();
    expect(css).toContain("font-family: 'IBM Plex Sans';");
    expect(css).toContain("font-family: 'JetBrains Mono';");
    expect(css).not.toContain("Variable'");
  });
});
