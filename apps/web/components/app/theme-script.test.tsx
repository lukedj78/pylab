// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APPLY_THEME_SCRIPT } from "../../lib/theme";
import { ThemeScript } from "./theme-script";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let errors: unknown[][];
beforeEach(() => {
  errors = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    errors.push(args);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

/** The console errors React printed, as text. */
const printed = () => errors.map((args) => args.map(String).join(" "));

describe("the theme's head script", () => {
  it("is in the server's HTML, so it runs before the first paint", () => {
    const html = renderToString(<ThemeScript />);
    expect(html).toContain("<script>");
    expect(html).toContain("pylab-theme");
  });

  it("hydrates without a mismatch or a console error, then leaves the head without it", async () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(<ThemeScript />);
    document.body.append(container);
    const recovered: unknown[] = [];
    await act(async () => {
      hydrateRoot(container, <ThemeScript />, { onRecoverableError: (error) => recovered.push(error) });
    });
    expect(recovered).toEqual([]);
    expect(printed()).toEqual([]);
    // It already ran from the server's HTML; React takes it away once hydrated.
    expect(container.querySelector("script")).toBeNull();
  });

  it("drawn in the browser (the root layout again, after a change of language), it adds no script and no console error", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    await act(async () => {
      createRoot(container).render(<ThemeScript />);
    });
    expect(container.querySelector("script")).toBeNull();
    expect(printed()).toEqual([]);
  });

  it("the check catches the error it guards against: a plain <script> drawn in the browser", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    await act(async () => {
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the fixed script, to prove the test sees React's warning.
      createRoot(container).render(<script dangerouslySetInnerHTML={{ __html: APPLY_THEME_SCRIPT }} />);
    });
    expect(printed().join("\n")).toContain("Encountered a script tag while rendering React component");
  });
});
