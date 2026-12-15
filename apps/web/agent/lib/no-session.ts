/**
 * What a tool answers without a PyLab session. In a module of its own, with no import, so a workflow tool's body can
 * use it: the workflow bundle takes nothing from the database's module graph.
 */
export const NO_SESSION = {
  error: "No PyLab session: this tool only works for a signed-in learner. Tell the person to sign in.",
} as const;
