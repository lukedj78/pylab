import { describe, expect, it } from "vitest";
import { DOC_REFS, DOCS_VERSION, docLinksFor, docUrl } from "./doc-links.ts";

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
});
