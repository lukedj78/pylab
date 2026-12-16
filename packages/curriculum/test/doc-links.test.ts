import { describe, expect, it } from "vitest";
import {
  DOC_REFS,
  DOCS_VERSION,
  docLinksFor,
  docLinksOf,
  docUrl,
  isDocUrl,
  keepDocLinks,
  splitDocLinks,
} from "../src/doc-links.ts";

describe("doc links", () => {
  it("gives every construct at least one reference", () => {
    for (const [construct, refs] of Object.entries(DOC_REFS)) expect(refs.length, construct).toBeGreaterThan(0);
  });

  it("follows the learner's language", () => {
    const [ref] = DOC_REFS.for;
    expect(docUrl(ref as never, "en")).toBe(
      `https://docs.python.org/${DOCS_VERSION}/tutorial/controlflow.html#for-statements`,
    );
    expect(docUrl(ref as never, "it")).toBe(
      `https://docs.python.org/it/${DOCS_VERSION}/tutorial/controlflow.html#for-statements`,
    );
  });

  it("lists each page once and at most three", () => {
    const links = docLinksFor(["if", "elif", "for", "range", "while"], "it");
    expect(links).toHaveLength(3);
    expect(new Set(links.map((link) => link.url)).size).toBe(3);
  });

  it("turns references into links in the learner's language, each page once", () => {
    const links = docLinksOf([...DOC_REFS.if, ...DOC_REFS.elif, ...DOC_REFS.for], "it");
    expect(links.map((link) => link.label)).toEqual(["L'istruzione if", "L'istruzione for"]);
    expect(links.every((link) => link.url.startsWith(`https://docs.python.org/it/${DOCS_VERSION}/`))).toBe(true);
  });

  describe("the tutor's links", () => {
    const [forRef] = DOC_REFS.for;
    const en = docUrl(forRef as never, "en");
    const it_ = docUrl(forRef as never, "it");

    it("knows the registry's URLs in both languages, and nothing else", () => {
      expect(isDocUrl(en)).toBe(true);
      expect(isDocUrl(it_)).toBe(true);
      expect(isDocUrl(`https://docs.python.org/${DOCS_VERSION}/tutorial/controlflow.html`)).toBe(false);
      expect(isDocUrl("https://example.com/for")).toBe(false);
    });

    it("keeps registry links and takes out any other, a Markdown one keeping its label", () => {
      expect(keepDocLinks(`Leggi ${it_}.`)).toBe(`Leggi ${it_}.`);
      expect(keepDocLinks(`Leggi [la guida](${it_}).`)).toBe(`Leggi [la guida](${it_}).`);
      expect(keepDocLinks("Leggi [la guida](https://example.com/for) o https://docs.python.org/3/made-up.html.")).toBe(
        "Leggi la guida o .",
      );
    });

    it("finds a registry link inside emphasis, quotes or an ellipsis", () => {
      for (const wrapped of [`**${it_}**`, `“${it_}”`, `${it_}…`, `_${it_}_`]) {
        expect(keepDocLinks(`vedi ${wrapped}`)).toBe(`vedi ${wrapped}`);
        expect(splitDocLinks(wrapped)).toContainEqual({ url: it_, label: "L'istruzione for" });
      }
    });

    it("cuts a text into plain runs and registry links, a bare URL showing its label", () => {
      expect(splitDocLinks(`Vedi ${en}, oppure [qui](${it_}). Non https://example.com`)).toEqual([
        "Vedi ",
        { url: en, label: "for statements" },
        ", oppure ",
        { url: it_, label: "qui" },
        ". Non https://example.com",
      ]);
      expect(splitDocLinks("Nessun link")).toEqual(["Nessun link"]);
    });
  });
});
