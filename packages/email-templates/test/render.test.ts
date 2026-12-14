import { describe, expect, it } from "vitest";
import {
  EMAIL_LOCALES,
  emailMessages,
  emailPreviews,
  renderAccessCodeEmail,
  renderBetaInviteEmail,
  renderWelcomeEmail,
} from "../src/index.ts";

describe("every template", () => {
  for (const locale of EMAIL_LOCALES) {
    it(`renders subject, HTML and text in ${locale}, with no remote images`, async () => {
      const previews = await emailPreviews(locale);
      expect(previews.map((p) => p.id)).toEqual(["code", "invite", "welcome"]);
      for (const { message } of previews) {
        expect(message.subject.trim()).not.toBe("");
        expect(message.html).toContain(`lang="${locale}"`);
        expect(message.html).not.toMatch(/<img/);
        // Tailwind inlined every class into style="": only the phone media queries stay as classes.
        expect(message.html.match(/class="[^"]*"/g)?.every((c) => /^class="(max-sm_[\w-]+ ?)+"$/.test(c))).toBe(true);
        expect(message.html).not.toContain(`lang="${locale === "it" ? "en" : "it"}"`);
        expect(message.text).toContain("luca@example.com");
      }
    });
  }

  it("has the same message keys in Italian and English", () => {
    const keys = (node: unknown, prefix = ""): string[] =>
      node && typeof node === "object"
        ? Object.entries(node).flatMap(([k, v]) => keys(v, `${prefix}${k}.`))
        : [prefix.slice(0, -1)];
    expect(keys(emailMessages.it).sort()).toEqual(keys(emailMessages.en).sort());
  });
});

describe("renderAccessCodeEmail", () => {
  it("puts the code in the subject, the email and the text, in the recipient's language", async () => {
    const m = await renderAccessCodeEmail("it", { email: "a@b.it", name: "Luca" }, "123456");
    expect(m.to).toBe("a@b.it");
    expect(m.subject).toBe("123456 è il tuo codice per PyLab");
    expect(m.text.startsWith("Ciao Luca,\n")).toBe(true);
    expect(m.text).toContain("\n123456\n");
    expect(m.html).toContain("123456");
    expect(m.html).toContain("Ciao Luca,");
  });

  it("has no link or button: the code is typed on the page that asked for it", async () => {
    const m = await renderAccessCodeEmail("en", { email: "a@b.it", name: null }, "123456");
    expect(m.subject).toBe("123456 is your PyLab code");
    expect(m.text.startsWith("Hi,\n")).toBe(true);
    expect(m.text).not.toMatch(/https?:\/\//);
    expect(m.html).not.toMatch(/<a\s/);
  });

  it("escapes what it prints", async () => {
    const m = await renderAccessCodeEmail("en", { email: "<b>x</b>@b.it", name: "<i>Luca</i>" }, "123456");
    expect(m.html).not.toContain("<i>Luca</i>");
    expect(m.html).not.toContain("<b>x</b>");
  });
});

describe("renderBetaInviteEmail", () => {
  it("carries the link in the button, the fallback and the text, and says how long it works", async () => {
    const url = "https://pylab.app/it/invite/abc123";
    const m = await renderBetaInviteEmail("it", { email: "m@b.it" }, url, 14);
    expect(m.subject).toBe("Il tuo invito a PyLab");
    expect(m.html).toContain(`href="${url}"`);
    expect(m.html).toContain("14 giorni");
    expect(m.text).toContain(`\n${url}\n`);
    expect(m.text).toContain("m@b.it");
  });
});

describe("renderWelcomeEmail", () => {
  it("greets by name, lists the three steps and links the placement test", async () => {
    const url = "https://pylab.app/en/app/placement";
    const m = await renderWelcomeEmail("en", { email: "a@b.it", name: "Ada" }, url);
    expect(m.subject).toBe("Welcome to PyLab");
    expect(m.text.startsWith("Hi Ada,\n")).toBe(true);
    expect(m.text).toContain("3. One lesson a day:");
    expect(m.html).toContain(`href="${url}"`);
  });

  it("escapes the name", async () => {
    const m = await renderWelcomeEmail("en", { email: "a@b.it", name: "<i>Ada</i>" }, "https://pylab.app/x");
    expect(m.html).not.toContain("<i>Ada</i>");
  });
});
