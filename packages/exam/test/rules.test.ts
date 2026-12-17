import type { Band } from "@pylab/contracts";
import { describe, expect, it } from "vitest";
import {
  AI_EXAM_RULES,
  AI_RUBRIC_CRITERIA,
  carriedSkills,
  EXAM_RULES,
  EXAM_RULES_VERSION,
  type ExamAnswers,
  examRules,
  gradeExam,
  pickVersion,
  RUBRIC_AI_V1,
  RUBRIC_V1,
  retakeStatus,
  rubricVerdict,
  skillsToRepeat,
} from "../src/index.ts";

const DAY = 86_400_000;
const now = new Date("2027-01-31T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);

/** The rules table, band by band (PRD Decisions 4). */
const TABLE: { band: Band; write: [number, number]; project: boolean }[] = [
  { band: "P1", write: [3, 4], project: false },
  { band: "P2", write: [3, 4], project: false },
  { band: "P3", write: [3, 4], project: false },
  { band: "P4", write: [2, 3], project: true },
  { band: "P5", write: [2, 3], project: true },
];

const solved = (count: number, of: number) => Array.from({ length: of }, (_, index) => index < count);

/** Answers that pass every part of a band's exam, at the threshold exactly. */
function passing(band: Band): ExamAnswers {
  const rules = EXAM_RULES[band];
  return {
    read_code: { kind: "closed", correct: 13, total: 20 },
    concepts: { kind: "closed", correct: 13, total: 20 },
    write_code: { kind: "code", passed: solved(rules.writeCode.required, rules.writeCode.of) },
    debug: { kind: "code", passed: [true, true] },
    ...(rules.finalProject ? { project: { testsPassed: true, rubric: [true, true] } } : {}),
  };
}

describe.each(TABLE)("the $band exam", ({ band, write, project }) => {
  const rules = EXAM_RULES[band];

  it("has its fixed rules, versioned", () => {
    expect(rules).toMatchObject({
      version: EXAM_RULES_VERSION,
      band,
      closedThreshold: 0.65,
      writeCode: { required: write[0], of: write[1] },
      debug: { required: 2, of: 2 },
      finalProject: project,
      partialValidDays: 30,
      retakeAfterDays: 7,
      retakeAfterSessions: 5,
      versions: 3,
    });
  });

  it("promotes at the thresholds exactly, and records the rules' version", () => {
    const verdict = gradeExam(band, passing(band));
    expect(verdict).toMatchObject({ status: "decided", promoted: true, rulesVersion: EXAM_RULES_VERSION, band });
    if (verdict.status === "decided")
      expect(verdict.passedNow).toEqual(["read_code", "write_code", "debug", "concepts"]);
  });

  it.each([
    ["read_code", { read_code: { kind: "closed", correct: 12, total: 20 } }],
    ["concepts", { concepts: { kind: "closed", correct: 6, total: 10 } }],
    ["write_code", { write_code: { kind: "code", passed: solved(write[0] - 1, write[1]) } }],
    ["debug", { debug: { kind: "code", passed: [true, false] } }],
  ] as const)("fails %s one short of its threshold: a partial promotion", (skill, change) => {
    const verdict = gradeExam(band, { ...passing(band), ...change });
    if (verdict.status !== "decided") throw new Error("not decided");
    expect(verdict.promoted).toBe(false);
    expect(verdict.skills[skill].passed).toBe(false);
    expect(verdict.passedNow).toHaveLength(3);
    expect(verdict.passedNow).not.toContain(skill);
  });

  if (project) {
    it("needs the final project: exercises, then its tests, then the rubric, a third run when two disagree", () => {
      const base = passing(band);
      const withProject = (testsPassed: boolean, rubric: boolean[]) =>
        gradeExam(band, { ...base, project: { testsPassed, rubric } });
      const writeOf = (verdict: ReturnType<typeof gradeExam>) =>
        verdict.status === "decided" ? verdict.skills.write_code : verdict.status;
      expect(writeOf(withProject(false, []))).toMatchObject({
        passed: false,
        project: { testsPassed: false, rubric: "not_met" },
      });
      expect(writeOf(withProject(true, []))).toBe("needs_rubric");
      expect(writeOf(withProject(true, [false, false]))).toMatchObject({
        passed: false,
        project: { testsPassed: true, rubric: "not_met" },
      });
      expect(writeOf(withProject(true, [true, false]))).toBe("third_run");
      expect(writeOf(withProject(true, [true, false, true]))).toMatchObject({ passed: true });
      expect(writeOf(withProject(true, [false, true, false]))).toMatchObject({ passed: false });
      expect(() => gradeExam(band, { ...base, project: undefined })).toThrow(/final project/);
    });

    it("spends no rubric run on exercises that already failed", () => {
      const failed = { kind: "code", passed: solved(write[0] - 1, write[1]) } as const;
      const verdict = gradeExam(band, {
        ...passing(band),
        write_code: failed,
        project: { testsPassed: true, rubric: [true, false] },
      });
      expect(verdict).toMatchObject({ status: "decided", promoted: false });
      if (verdict.status === "decided") expect(verdict.skills.write_code.project).toBeUndefined();
    });
  } else {
    it("has no final project and no rubric: tests alone decide", () => {
      const verdict = gradeExam(band, { ...passing(band), project: { testsPassed: false, rubric: [false, false] } });
      expect(verdict).toMatchObject({ status: "decided", promoted: true });
    });
  }
});

describe("grading", () => {
  it("takes 65% in whole hundredths: 13 of 20 passes, 64 of 100 does not, nothing asked never passes", () => {
    const of = (correct: number, total: number) =>
      gradeExam("P1", { ...passing("P1"), read_code: { kind: "closed", correct, total } });
    const read = (verdict: ReturnType<typeof gradeExam>) =>
      verdict.status === "decided" ? verdict.skills.read_code : null;
    expect(read(of(13, 20))?.passed).toBe(true);
    expect(read(of(64, 100))?.passed).toBe(false);
    expect(read(of(65, 100))?.passed).toBe(true);
    expect(read(of(0, 0))?.passed).toBe(false);
    for (const [correct, total] of [
      [11, 17],
      [20, 31],
      [24, 37],
      [129, 200],
    ] as const) {
      expect(read(of(correct, total))?.passed, `${correct}/${total}`).toBe(false);
    }
    expect(() => of(5, 4)).toThrow(/out of range/);
    expect(() => of(1.5, 4)).toThrow(/out of range/);
    expect(() => of(Number.NaN, 4)).toThrow(/out of range/);
  });

  it("refuses a code part that is not the exam's exercises, and a part neither answered nor carried", () => {
    expect(() => gradeExam("P1", { ...passing("P1"), write_code: { kind: "code", passed: solved(5, 5) } })).toThrow(
      /the exam has 4/,
    );
    expect(() => gradeExam("P4", { ...passing("P4"), write_code: { kind: "code", passed: [true, true] } })).toThrow(
      /the exam has 3/,
    );
    expect(() => gradeExam("P1", { ...passing("P1"), debug: { kind: "code", passed: [true] } })).toThrow(/debug/);
    const { debug: _debug, ...noDebug } = passing("P1");
    expect(() => gradeExam("P1", noDebug)).toThrow(/debug/);
  });

  it("does not ask a carried skill again, and promotes with the rest", () => {
    const { write_code: _write, ...rest } = passing("P2");
    const verdict = gradeExam("P2", rest, { carried: ["write_code"] });
    expect(verdict).toMatchObject({ status: "decided", promoted: true });
    if (verdict.status === "decided") {
      expect(verdict.skills.write_code).toMatchObject({ passed: true, carried: true });
      // Carried, so not passed now: storing passedNow never renews it.
      expect(verdict.passedNow).toEqual(["read_code", "debug", "concepts"]);
    }
  });

  it("keeps every version of the rules: an old attempt is graded under its own", () => {
    expect(examRules("P1", EXAM_RULES_VERSION)).toBe(EXAM_RULES.P1);
    expect(gradeExam("P1", passing("P1"), { rulesVersion: EXAM_RULES_VERSION })).toMatchObject({
      rulesVersion: EXAM_RULES_VERSION,
    });
    expect(() => examRules("P1", "1999-01-01.1")).toThrow(/no rules version/);
  });

  it("grades the AI track's exam like P4–P5, with its final project, and never on the band's own rules (#20)", () => {
    expect(examRules("P3", EXAM_RULES_VERSION, "ai")).toBe(AI_EXAM_RULES);
    expect(AI_EXAM_RULES).toMatchObject({
      band: "P3",
      versions: EXAM_RULES.P4.versions,
      finalProject: true,
      writeCode: EXAM_RULES.P4.writeCode,
      rubric: RUBRIC_AI_V1,
    });
    // Its rubric asks only for what the track teaches: no type hints (P4), the model's answers checked instead (#24).
    expect(RUBRIC_AI_V1.criteria.map((c) => c.id)).toEqual([...AI_RUBRIC_CRITERIA]);
    expect(AI_RUBRIC_CRITERIA).not.toContain("public_type_hints");
    expect(RUBRIC_AI_V1.criteria.slice(0, 4)).toEqual(RUBRIC_V1.criteria.slice(0, 4));
    expect(RUBRIC_AI_V1.required).toBe(RUBRIC_V1.required);
    expect(examRules("P3", EXAM_RULES_VERSION)).toBe(EXAM_RULES.P3);
    expect(EXAM_RULES.P3.finalProject).toBe(false);
    expect(() => examRules("P3", "1999-01-01.1", "ai")).toThrow(/no AI exam rules/);
  });

  it("decides the rubric from two runs that agree, or the third", () => {
    expect(rubricVerdict([true, true])).toBe("met");
    expect(rubricVerdict([false, false])).toBe("not_met");
    expect(rubricVerdict([false, true])).toBe("third_run");
    expect(rubricVerdict([false, true, true])).toBe("met");
    expect(() => rubricVerdict([true])).toThrow();
    expect(() => rubricVerdict([true, true, true, true])).toThrow();
  });
});

describe("partial promotion and retake", () => {
  it("carries the skills passed in the last 30 days, each from the attempt that passed it", () => {
    const attempts = [
      { finishedAt: daysAgo(40), version: 1, passedNow: ["debug" as const] },
      { finishedAt: daysAgo(20), version: 2, passedNow: ["read_code" as const, "concepts" as const] },
      // Concepts carried into this one is not in its passedNow: it still dates from 20 days ago.
      { finishedAt: daysAgo(5), version: 3, passedNow: [] },
    ];
    expect(carriedSkills("P1", attempts, now)).toEqual(["read_code", "concepts"]);
    expect(carriedSkills("P1", attempts, new Date(now.getTime() + 11 * DAY))).toEqual([]);
    expect(skillsToRepeat(["read_code", "concepts"])).toEqual(["write_code", "debug"]);
    expect(carriedSkills("P1", [], now)).toEqual([]);
  });

  it("opens a new attempt after 7 days and 5 sessions, both", () => {
    expect(retakeStatus("P1", null, now)).toEqual({ open: true });
    expect(retakeStatus("P1", { finishedAt: daysAgo(7), sessionsSince: 5 }, now)).toEqual({ open: true });
    expect(retakeStatus("P1", { finishedAt: daysAgo(6), sessionsSince: 9 }, now)).toEqual({
      open: false,
      opensOn: new Date(daysAgo(6).getTime() + 7 * DAY),
      sessionsMissing: 0,
    });
    expect(retakeStatus("P1", { finishedAt: daysAgo(30), sessionsSince: 3 }, now)).toMatchObject({
      open: false,
      sessionsMissing: 2,
    });
    expect(retakeStatus("P1", { finishedAt: daysAgo(30), sessionsSince: -1 }, now)).toMatchObject({
      sessionsMissing: 5,
    });
  });
});

describe("versions", () => {
  it("takes a version not seen yet, chosen by the seed", () => {
    expect([0, 1, 2].map((seed) => pickVersion("P1", [], seed))).toEqual([1, 2, 3]);
    expect(pickVersion("P1", [2], 0)).toBe(1);
    expect(pickVersion("P1", [2], 1)).toBe(3);
    expect(pickVersion("P1", [1, 3], 7)).toBe(2);
    expect(pickVersion("P1", [], -4)).toBe(2);
  });

  it("with all three seen, the one seen longest ago", () => {
    expect(pickVersion("P1", [1, 2, 3], 0)).toBe(1);
    expect(pickVersion("P1", [1, 2, 3, 1], 0)).toBe(2);
    expect(pickVersion("P1", [3, 1, 2, 3, 1], 5)).toBe(2);
  });

  it("refuses a seed that is not a number and a version that does not exist", () => {
    expect(() => pickVersion("P1", [], Number.NaN)).toThrow(/seed/);
    expect(() => pickVersion("P1", [], Number.POSITIVE_INFINITY)).toThrow(/seed/);
    expect(() => pickVersion("P1", [4], 0)).toThrow(/version 4/);
    expect(() => pickVersion("P1", [0], 0)).toThrow(/version 0/);
  });
});
