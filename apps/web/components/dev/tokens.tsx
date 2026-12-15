"use client";

import { useEffect, useState } from "react";

// The tokens of the PyLab theme (app/globals.css, .workflow/DESIGN.md), drawn from their CSS variables with the value
// the browser resolved: switch the theme and both the swatches and the values follow, so a wrong value shows here first.

const COLOR_GROUPS: { name: string; tokens: string[] }[] = [
  { name: "Superfici", tokens: ["page", "background", "card", "popover", "overlay", "header"] },
  { name: "Inchiostro", tokens: ["foreground", "muted-foreground", "subtle-foreground", "link", "icon"] },
  { name: "Linee", tokens: ["border", "border-muted", "halo", "ring", "track", "track-border"] },
  {
    name: "Azione",
    tokens: ["primary", "primary-foreground", "brand", "brand-foreground", "brand-soft", "accent"],
  },
  {
    name: "Selezione",
    tokens: ["selected", "selected-foreground", "active", "active-foreground", "highlight", "checked"],
  },
  {
    name: "Esiti",
    tokens: [
      "success",
      "success-soft",
      "destructive",
      "destructive-soft",
      "warning",
      "warning-soft",
      "info",
      "info-soft",
      "violet",
      "violet-soft",
    ],
  },
  { name: "Grafici", tokens: ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"] },
];

const TYPE_SCALE: { token: string; className: string; sample: string }[] = [
  { token: "text-display", className: "text-display", sample: "Impara Python" },
  { token: "text-heading-lg", className: "text-heading-lg", sample: "Il tuo percorso" },
  { token: "text-heading", className: "text-heading", sample: "Lezione di oggi" },
  { token: "text-heading-sm", className: "text-heading-sm", sample: "Cicli e condizioni" },
  { token: "text-subheading", className: "text-subheading", sample: "Scrivi un ciclo che somma solo i numeri pari." },
  { token: "text-body", className: "text-body", sample: "Hai 3 carte da ripassare oggi." },
  { token: "text-sm", className: "text-sm", sample: "Stima dell'AI, non una certificazione." },
  { token: "text-caption", className: "text-caption uppercase tracking-[0.18em]", sample: "Modulo 3 di 6" },
  { token: "font-mono", className: "font-mono text-sm", sample: "for n in numeri: total += n" },
];

const RADII = [
  "radius-check",
  "radius-sm",
  "radius-input",
  "radius-pill",
  "radius-day",
  "radius-surface",
  "radius-feature",
];
const SHADOWS = ["shadow-popup", "shadow-glow", "shadow-brand"];

/** The value each variable resolves to now, read again whenever <html> changes theme. */
function useResolved(names: readonly string[]): Record<string, string> {
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    const read = () => {
      const style = getComputedStyle(document.documentElement);
      setValues(Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()])));
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => observer.disconnect();
  }, [names]);
  return values;
}

const ALL = [...COLOR_GROUPS.flatMap((group) => group.tokens), ...RADII, ...SHADOWS];

function Heading({ children }: { children: string }) {
  return <h3 className="font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">{children}</h3>;
}

export function Tokens() {
  const values = useResolved(ALL);
  return (
    <div className="grid gap-10">
      {COLOR_GROUPS.map((group) => (
        <div key={group.name} className="grid gap-3">
          <Heading>{group.name}</Heading>
          <ul className="m-0 grid list-none grid-cols-2 gap-4 p-0 sm:grid-cols-3 lg:grid-cols-6">
            {group.tokens.map((token) => (
              <li key={token} className="grid gap-2">
                <div
                  aria-hidden
                  className="h-14 rounded-(--radius-sm) border border-border"
                  style={{ background: `var(--${token})` }}
                />
                <code className="font-mono text-xs">--{token}</code>
                <code className="truncate font-mono text-xs text-muted-foreground">{values[token] ?? "…"}</code>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div className="grid gap-3">
        <Heading>Tipografia</Heading>
        <ul className="m-0 grid list-none gap-4 p-0">
          {TYPE_SCALE.map((entry) => (
            <li key={entry.token} className="grid gap-1 border-b border-border-muted pb-4 last:border-b-0">
              <code className="font-mono text-xs text-muted-foreground">{entry.token}</code>
              <p className={`m-0 ${entry.className}`}>{entry.sample}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-3">
        <Heading>Raggi</Heading>
        <ul className="m-0 flex list-none flex-wrap gap-6 p-0">
          {RADII.map((token) => (
            <li key={token} className="grid justify-items-start gap-2">
              <div
                aria-hidden
                className="size-16 border-2 border-foreground bg-brand-soft"
                style={{ borderRadius: `var(--${token})` }}
              />
              <code className="font-mono text-xs">--{token}</code>
              <code className="font-mono text-xs text-muted-foreground">{values[token] ?? "…"}</code>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-3">
        <Heading>Ombre</Heading>
        <ul className="m-0 grid list-none gap-6 p-0 sm:grid-cols-3">
          {SHADOWS.map((token) => (
            <li key={token} className="grid gap-2">
              <div
                aria-hidden
                className="h-20 rounded-(--radius-surface) bg-popover"
                style={{ boxShadow: `var(--${token})` }}
              />
              <code className="font-mono text-xs">--{token}</code>
              <code className="truncate font-mono text-xs text-muted-foreground">{values[token] ?? "…"}</code>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
