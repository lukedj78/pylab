import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import it_ from "../messages/it.json";

const itT = createTranslator({ locale: "it", messages: it_ });
const enT = createTranslator({ locale: "en", messages: en });
const plain = (t: typeof itT, key: string, values: Record<string, string | number>) =>
  // biome-ignore lint/suspicious/noExplicitAny: dynamic key in a test
  (t.rich as any)(key, { ...values, b: (chunks: unknown) => `*${chunks}*` });

describe("counted phrases use plurals", () => {
  it("italian trail and module-done lines", () => {
    for (const key of ["Today.trailSummary", "Lesson.moduleDone.pathSummary"]) {
      const values = { done: 1, total: 3, band: "P2", target: "P2" };
      expect(plain(itT, key, values)).toBe("1 modulo su 3 · poi l'esame P2");
      expect(plain(itT, key, { ...values, done: 2 })).toBe("2 moduli su 3 · poi l'esame P2");
    }
  });

  it("italian last-result line", () => {
    expect(plain(itT, "Today.lastResultLine", { title: "T", firstTry: 1, total: 1 })).toBe(
      "*T*: 1 esercizio su 1 giusto al primo colpo.",
    );
    expect(plain(itT, "Today.lastResultLine", { title: "T", firstTry: 2, total: 3 })).toBe(
      "*T*: 2 esercizi su 3 giusti al primo colpo.",
    );
  });

  it("english lines", () => {
    expect(plain(enT, "Today.trailSummary", { done: 1, total: 3, band: "P2" })).toBe(
      "1 of 3 modules · then the P2 exam",
    );
    expect(plain(enT, "Today.trailSummary", { done: 1, total: 1, band: "P2" })).toBe(
      "1 of 1 module · then the P2 exam",
    );
    expect(plain(enT, "Lesson.moduleDone.pathSummary", { done: 2, total: 3, target: "P2" })).toBe(
      "2 of 3 modules · then the P2 exam",
    );
    expect(plain(enT, "Today.lastResultLine", { title: "T", firstTry: 1, total: 1 })).toBe(
      "*T*: 1 of 1 exercise right the first time.",
    );
  });
});
