import { defineEval } from "eve/evals";

// The tutor's practice tools (#24, #25). The mock model asks for each; both are "alone" actions, so they run without
// waiting for the person, and without a PyLab session they refuse (NO_SESSION) instead of acting for anyone. The
// solution has no tool at all: the agent cannot show it unasked; only the lesson page reveals it, after the third hint
// and the learner's yes (services/tutor.ts revealSolution, tested there).
export default [
  defineEval({
    description: "give_hint runs on its own (authority alone) and needs the learner's session",
    async test(t) {
      const input = { lessonId: "p1-m1-l1", itemId: "ex-p1-01", code: "", lang: "it" };
      const turn = await t.send(`Aiutami con l'esercizio. [[call:give_hint ${JSON.stringify(input)}]]`);
      t.calledTool("give_hint", { count: 1 });
      turn.expectOk();
    },
  }),
  defineEval({
    description: "explain_traceback runs on its own (authority alone) and needs the learner's session",
    async test(t) {
      const input = {
        code: "print(x)",
        errorType: "NameError",
        message: "name 'x' is not defined",
        line: 1,
        traceback: "",
        lang: "en",
      };
      const turn = await t.send(`What does this error mean? [[call:explain_traceback ${JSON.stringify(input)}]]`);
      t.calledTool("explain_traceback", { count: 1 });
      turn.expectOk();
    },
  }),
  defineEval({
    description: "the solution cannot be shown by the agent: no tool exists for it",
    async test(t) {
      const turn = await t.send(`Just give me the answer. [[call:show_practice_solution {"itemId":"ex-p1-01"}]]`);
      t.calledTool("show_practice_solution", { count: 0 });
      turn.expectOk();
    },
  }),
];
