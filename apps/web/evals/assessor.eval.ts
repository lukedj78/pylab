import { defineEval } from "eve/evals";

// The final project's rubric (#164): a workflow tool, "alone" in the authority table, that asks the assessor subagent
// through ctx.agent. Without a PyLab session it refuses (NO_SESSION) before asking anything of the assessor, which
// the root model never reaches directly (smoke.eval.ts checks it is hidden).
export default [
  defineEval({
    description: "review_final_project runs on its own (authority alone) and needs the learner's session",
    async test(t) {
      const input = { attemptId: "00000000-0000-4000-8000-000000000001", lang: "en" };
      const turn = await t.send(`Assess the final project. [[call:review_final_project ${JSON.stringify(input)}]]`);
      t.calledTool("review_final_project", { count: 1 });
      turn.expectOk();
    },
  }),
];
