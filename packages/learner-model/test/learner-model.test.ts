import { fakeCurriculum } from "@pylab/curriculum/testing";
import { describe, expect, it } from "vitest";
import { type Attempt, examAttempts, itemsSummary, objectiveRecords, objectiveState } from "../src/index.ts";

const curriculum = fakeCurriculum();
let clock = Date.parse("2026-12-14T09:00:00Z");
const attempt = (itemId: string, passed: boolean): Attempt => {
  clock += 1000;
  return { itemId, passed, at: new Date(clock), verified: true };
};

describe("objective states", () => {
  it("not started without attempts", () => {
    expect(objectiveState(curriculum, "P1.BAS.1", [])).toBe("not_started");
    expect(objectiveState(curriculum, "P9.XXX.1", [attempt("out-p1-01", true)])).toBe("not_started");
  });

  it("practising until every evidence check is met, then evidenced", () => {
    // P1.BAS.1: ≥ 70 % on 2 closed items, 1 program solved.
    const some = [attempt("out-p1-01", true), attempt("mc-p1-01", true)];
    expect(objectiveState(curriculum, "P1.BAS.1", some)).toBe("practising");
    const all = [...some, attempt("ex-p1-01", false), attempt("ex-p1-01", true)];
    expect(objectiveState(curriculum, "P1.BAS.1", all)).toBe("evidenced");
  });

  it("closed accuracy below the bar keeps it practising", () => {
    const attempts = [attempt("out-p1-01", false), attempt("mc-p1-01", false), attempt("ex-p1-01", true)];
    expect(objectiveState(curriculum, "P1.BAS.1", attempts)).toBe("practising");
    const [record] = objectiveRecords(curriculum, attempts).filter((r) => r.objective.id === "P1.BAS.1");
    expect(record).toMatchObject({ attempts: 3, solved: 1, closedAccuracy: 0 });
  });

  it("a program solved after seeing the solution does not count", () => {
    const attempts = [attempt("out-p1-01", true), attempt("mc-p1-01", true), attempt("ex-p1-01", true)];
    expect(objectiveState(curriculum, "P1.BAS.1", attempts, new Set(["ex-p1-01"]))).toBe("practising");
  });

  it("ignores items that no longer exist", () => {
    const records = objectiveRecords(curriculum, [attempt("ex-p1-999", true)]);
    expect(records.every((r) => r.state === "not_started")).toBe(true);
    expect(records.find((r) => r.objective.id === "P1.BAS.1")?.closedAccuracy).toBeNull();
  });
});

describe("exam attempts", () => {
  it("keep only what the server graded: a browser-graded code check never counts towards the exam", () => {
    const closed = attempt("out-p1-01", true);
    const browser = { ...attempt("ex-p1-01", true), verified: false };
    const server = { ...attempt("ex-p1-01", true), verified: true };
    expect(examAttempts([closed, browser, server])).toEqual([closed, server]);
    const attempts = [attempt("out-p1-01", true), attempt("mc-p1-01", true), browser];
    expect(objectiveState(curriculum, "P1.BAS.1", attempts)).toBe("evidenced");
    expect(objectiveState(curriculum, "P1.BAS.1", examAttempts(attempts))).toBe("practising");
  });
});

describe("items summary", () => {
  it("counts first-try and solved items, the shown solution excluded", () => {
    const attempts = [
      attempt("out-p1-01", true),
      attempt("ex-p1-01", false),
      attempt("ex-p1-01", true),
      attempt("mc-p1-01", true),
    ];
    expect(itemsSummary(["out-p1-01", "ex-p1-01", "mc-p1-01", "bug-p1-01"], attempts)).toEqual({
      attempted: 3,
      firstTry: 2,
      solved: 3,
      total: 4,
    });
    expect(itemsSummary(["mc-p1-01"], attempts, new Set(["mc-p1-01"]))).toMatchObject({ firstTry: 0, solved: 0 });
  });
});
