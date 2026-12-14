# Agent tools

One file per tool: `tools/<name>.ts` default-exports one `defineTool` (or `defineWorkflowTool`) whose name is the file
name. Every tool:

1. has its row in `agentTools` (`packages/contracts/src/authority.ts`) first, with its role and the action it takes;
   `defineAgentTools` refuses a row for a "never" action (answering a test or exam item, submitting an exam, reading
   hidden tests, deleting the account), so no such tool can exist;
2. takes its approval from the authority table with `approvalFor("<name>")` (`lib/authority.ts`): "alone" runs,
   "ask first" asks the person with the PRD's sentence;
3. takes the learner from the session with `turnLearner(ctx.session)` (`lib/learner.ts`), never from its input: no
   tool takes a user id. Without a session it returns `NO_SESSION`;
4. hands the work to `@pylab/services`, the only domain door.

`lib/authority.test.ts` checks that the files here and the registry rows match one to one. The first tools come with
the traceback explanation (#24), the graded hints (#25) and the exercise drafts (#34).
