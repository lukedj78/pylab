import { pixelBasedPreset, type TailwindConfig } from "react-email";

/**
 * The PyLab tokens (.workflow/DESIGN.md) as literal hex values under the app's names: email clients read neither
 * CSS variables nor globals.css, and <Tailwind> inlines these at render. Light only. Pixel sizes, because many
 * clients ignore rem.
 */
export const theme: TailwindConfig = {
  presets: [pixelBasedPreset],
  theme: {
    extend: {
      colors: {
        primary: "#000000",
        "on-primary": "#FDFCFC",
        surface: "#FDFCFC",
        "surface-raised": "#FFFFFF",
        "surface-sunken": "#F5F3F1",
        "on-surface": "#000000",
        "on-surface-strong": "#44403B",
        "on-surface-muted": "#6B655E",
        outline: "#EBE8E4",
        "outline-strong": "#8E8880",
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "'Segoe UI'", "Helvetica", "Arial", "sans-serif"],
        mono: ["'Geist Mono'", "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      fontSize: {
        small: ["13px", { lineHeight: "19px" }],
        label: ["14px", { lineHeight: "20px" }],
        body: ["16px", { lineHeight: "24px" }],
        brand: ["20px", { lineHeight: "26px" }],
        heading: ["32px", { lineHeight: "36px" }],
        code: ["36px", { lineHeight: "44px" }],
      },
      borderRadius: { pill: "9999px", card: "20px" },
      maxWidth: { email: "600px" },
    },
  },
};
