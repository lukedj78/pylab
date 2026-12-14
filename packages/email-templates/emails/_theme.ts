import { pixelBasedPreset, type TailwindConfig } from "react-email";

/**
 * The PyLab tokens (.workflow/DESIGN.md: slate and white, one cyan) as literal hex values under the app's names: email clients read neither
 * CSS variables nor globals.css, and <Tailwind> inlines these at render. Light only (the mail client decides the rest). Pixel sizes, because many
 * clients ignore rem.
 */
export const theme: TailwindConfig = {
  presets: [pixelBasedPreset],
  theme: {
    extend: {
      colors: {
        primary: "#00bcff",
        "on-primary": "#0f172a",
        "brand-soft": "#dff4ff",
        link: "#0069a8",
        surface: "#f1f5f9",
        "surface-raised": "#ffffff",
        "surface-sunken": "#f1f5f9",
        "on-surface": "#1d293d",
        "on-surface-strong": "#45556c",
        "on-surface-muted": "#62748e",
        outline: "#e2e8f0",
        ink: "#1d293d",
      },
      fontFamily: {
        sans: [
          "'IBM Plex Sans'",
          "-apple-system",
          "BlinkMacSystemFont",
          "'Segoe UI'",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
        mono: ["'JetBrains Mono'", "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      fontSize: {
        small: ["13px", { lineHeight: "19px" }],
        label: ["14px", { lineHeight: "20px" }],
        body: ["16px", { lineHeight: "24px" }],
        brand: ["20px", { lineHeight: "26px" }],
        heading: ["28px", { lineHeight: "35px" }],
        code: ["36px", { lineHeight: "44px" }],
      },
      borderRadius: { pill: "9999px", card: "12px", control: "8px" },
      maxWidth: { email: "600px" },
    },
  },
};
