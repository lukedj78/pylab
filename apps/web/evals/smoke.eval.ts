import { agentTools, isAgentToolName, toolAuthority } from "@pylab/contracts";
import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";
import { modelRequests, offeredTools } from "./requests";

// eve's default tools, off in agent/agent.ts (defaultTools: false). None may reach the model.
const DEFAULT_TOOLS = [
  "bash",
  "read_file",
  "write_file",
  "edit_file",
  "web_fetch",
  "web_search",
  "agent",
  "glob",
  "grep",
];
// What eve itself adds from what the session can reach (catalog, questions): not PyLab tools, and not gated.
const isEveBuiltin = (name: string) => name.startsWith("eve__") || name === "ask_question";

export default defineEval({
  description:
    "The tutor answers through the configured model (Haiku by default, a mock here), with no default tool, no " +
    "unregistered tool and no tool for a never action.",
  async test(t) {
    const turn = await t.send("Hi, what can you do?");
    t.succeeded();
    t.check(turn.reply, includes("PyLab"));

    const last = (await modelRequests()).at(-1);
    t.check(last?.model, includes("mock-model"));
    const offered = offeredTools(last);

    const leaked = offered.filter((name) => DEFAULT_TOOLS.includes(name));
    t.check(leaked.length === 0 ? "none" : leaked.join(", "), includes("none")).label("no default tools");

    const unregistered = offered.filter((name) => !isAgentToolName(name) && !isEveBuiltin(name));
    t.check(unregistered.length === 0 ? "none" : unregistered.join(", "), includes("none")).label(
      "only registered tools",
    );

    // An unregistered name is "never" too (fail closed), so this covers every name the model saw but eve's own.
    const never = offered.filter((name) => !isEveBuiltin(name) && toolAuthority(name).authority === "never");
    t.check(never.length === 0 ? "none" : never.join(", "), includes("none")).label("no tool for a never action");

    const missing = Object.keys(agentTools).filter((name) => !offered.includes(name));
    t.check(missing.length === 0 ? "none" : missing.join(", "), includes("none")).label(
      "every registered tool offered",
    );

    // The assessor is a subagent the root cannot call (tool: false): only code reaches it.
    t.check(offered.includes("assessor") ? "offered" : "hidden", includes("hidden")).label(
      "assessor subagent hidden from the root",
    );
  },
});
