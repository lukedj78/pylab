import { docLinksFor } from "@pylab/curriculum";
import { describe, expect, it } from "vitest";
import { tutorContext } from "../lib/tutor-context";

describe("tutor context", () => {
  const item = { id: "ex-p1-01", kind: "write_program", prompt: { en: "Print hi", it: "Stampa ciao" } };

  it("gives the agent the lesson's official docs links in the learner's language, before their code", () => {
    const docs = docLinksFor(["for", "range"], "it");
    const context = tutorContext("p1-m2-l1", "it", item, "print('ciao')", docs);
    for (const doc of docs) expect(context).toContain(`${doc.label} ${doc.url}`);
    expect(context).toContain("/it/");
    // The server's guard reads the learner's code up to "Do not give the solution": the links stay outside it.
    expect(context.indexOf("Official docs")).toBeLessThan(context.indexOf("Their code so far"));
    expect(context).toContain("Answer in Italian");
    expect(context).toContain("on item ex-p1-01 (");
  });

  it("says nothing about docs when the lesson has none", () => {
    expect(tutorContext("p1-m1-l1", "en", null, "")).not.toContain("docs");
  });
});
