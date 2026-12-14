import { MILESTONE_IDS } from "@pylab/progress-policy";
import { describe, expect, it } from "vitest";
import { milestoneParts } from "../components/milestones/milestone-text.ts";
import en from "../messages/en.json";
import it_ from "../messages/it.json";

describe("milestone words", () => {
  it("splits a level key into its id and band, and leaves the others alone", () => {
    expect(milestoneParts("level-P3")).toEqual({ id: "level", band: "P3" });
    expect(milestoneParts("first-run")).toEqual({ id: "first-run", band: null });
  });

  it.each([
    ["en", en],
    ["it", it_],
  ] as const)("names and explains every milestone in %s", (_lang, messages) => {
    for (const id of MILESTONE_IDS) {
      expect(messages.Milestones.names[id]).toBeTruthy();
      expect(messages.Milestones.howTo[id]).toBeTruthy();
    }
  });

  it("uses the names approved in PRD Decisions 6 and board G3", () => {
    const approved = {
      "first-run": "Primo programma",
      "first-lesson": "Prima lezione",
      "first-module": "Primo modulo",
      "first-try": "Al primo colpo",
      "error-fixed": "Errore corretto",
      "no-hints": "Da solo",
      "review-5": "Memoria in forma",
      "sessions-3": "Tre sessioni",
      "sessions-10": "Dieci sessioni",
      "week-full": "Settimana piena",
      "streak-4": "4 settimane di fila",
    } as const;
    for (const [id, name] of Object.entries(approved)) {
      expect(it_.Milestones.names[id as keyof typeof approved]).toBe(name);
    }
  });
});
