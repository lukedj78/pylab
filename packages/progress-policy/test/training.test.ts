import { fakeCurriculum } from "@pylab/curriculum/testing";
import { pathSteps } from "@pylab/paths";
import { describe, expect, it } from "vitest";
import { missedObjectives, trainingPlan } from "../src/index.ts";

const curriculum = fakeCurriculum();

describe("the objectives an exam missed (US-15)", () => {
  it("takes the wrong answers of the skills not passed, each objective once, in the order asked", () => {
    const missed = missedObjectives(
      [
        { objective: "P1.BAS.1", skill: "read_code", correct: false },
        { objective: "P1.LOP.1", skill: "write_code", correct: false },
        { objective: "P1.CND.2", skill: "write_code", correct: true },
        { objective: "P1.LOP.1", skill: "write_code", correct: false },
        { objective: "P1.BAS.2", skill: "write_code", correct: false },
      ],
      ["write_code"],
    );
    expect(missed).toEqual(["P1.LOP.1", "P1.BAS.2"]);
  });

  it("is empty when every skill passed", () => {
    expect(missedObjectives([{ objective: "P1.BAS.1", skill: "debug", correct: false }], [])).toEqual([]);
  });
});

describe("the sessions added to the path", () => {
  const teaches = (objective: string) =>
    pathSteps(curriculum, "P1_P2").filter((step) => step.objectives.includes(objective) && !("item" in step));

  it("plans five sessions taking the missed objectives in turn, on the lessons that teach them", () => {
    const plan = trainingPlan(curriculum, "P1_P2", ["P1.LOP.1", "P1.BAS.2"], 5, 0);
    expect(plan).toHaveLength(5);
    expect(plan.map((session) => session.number)).toEqual([1, 2, 3, 4, 5]);
    expect(plan.map((session) => session.objective)).toEqual([
      "P1.LOP.1",
      "P1.BAS.2",
      "P1.LOP.1",
      "P1.BAS.2",
      "P1.LOP.1",
    ]);
    for (const session of plan) expect(teaches(session.objective).map((step) => step.id)).toContain(session.step.id);
    expect(plan.every((session) => !session.done)).toBe(true);
  });

  it("marks done the sessions already practised, the first ones first", () => {
    const plan = trainingPlan(curriculum, "P1_P2", ["P1.LOP.1"], 5, 2);
    expect(plan.map((session) => session.done)).toEqual([true, true, false, false, false]);
    expect(trainingPlan(curriculum, "P1_P2", ["P1.LOP.1"], 5, 9).every((session) => session.done)).toBe(true);
  });

  it("is empty when nothing was missed or the path teaches none of it", () => {
    expect(trainingPlan(curriculum, "P1_P2", [], 5, 0)).toEqual([]);
    expect(trainingPlan(curriculum, "P1_P2", ["P9.XXX.1"], 5, 0)).toEqual([]);
    expect(trainingPlan(curriculum, "P1_P2", ["P1.LOP.1"], 0, 0)).toEqual([]);
  });
});
