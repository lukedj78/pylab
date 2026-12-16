// A stand-in for an OpenAI-compatible endpoint, so the eval drives the real ModelRouter path
// (AI_MODEL_DEFAULT=openai-compatible:…) with no provider, no key, no network and no cost. Same approach as Fluently.
// It answers every chat completion with a fixed reply, or with the tool call a message asks for
// (`[[call:<tool> <json input>]]`), and keeps each request so the eval can check what the agent sent to the model.
// A final project to review (a message with `<project>`, packages/exam rubricMessage) gets a rubric draft instead: every
// criterion met, unless the project defines a function called `f` (a poor name), which leaves two of them not met. A
// project with the comment `# mock: refuse twice` gets a draft the checks refuse (a line it does not have) the first
// two times it is asked: its first run fails, and the attempt waits for an admin (#166). A message with
// `# mock: provider down` gets a 503: the AI exam's project sees the service down (#20).
import { createServer } from "node:http";

export const MOCK_REPLY = "Hi! I'm the PyLab tutor.";
const CALL = /\[\[call:(\w+)\s*(\{.*\})?\]\]/;

const textOf = (content) =>
  typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content.map((part) => (typeof part?.text === "string" ? part.text : "")).join("")
      : "";

/** The assessor's draft for a rubric message: one entry per criterion, about the first line of the project. */
export function rubricDraftFor(message, asked = 1) {
  const criteria = [...message.matchAll(/^- ([a-z_]+): /gm)].map((match) => match[1]);
  const project = /<project>\n([\s\S]*)\n<\/project>/.exec(message)?.[1] ?? "";
  const lines = project.split("\n").map((line) => line.replace(/^\s*\d+ \| /, ""));
  const line = Math.max(1, lines.findIndex((text) => text.trim() !== "") + 1);
  const poor = lines.some((text) => /\bdef f\(/.test(text));
  const refused = asked <= 2 && lines.some((text) => text.includes("# mock: refuse twice"));
  return {
    criteria: criteria.map((criterion, index) => {
      const met = !(poor && index < 2);
      return {
        criterion,
        met,
        line: refused ? lines.length + 10 : line,
        function: null,
        note: met ? "Clear and tidy here, keep it this way." : "Give each function a name that says what it does.",
      };
    }),
  };
}

export function startMockOpenAI(port) {
  const requests = [];
  /** How many times each rubric message was asked. */
  const rubricAsks = new Map();
  const server = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/__requests") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(requests));
    }
    if (req.method !== "POST" || !req.url?.endsWith("/chat/completions")) {
      res.writeHead(404);
      return res.end();
    }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    requests.push(body);

    const messages = body.messages ?? [];
    const last = messages.at(-1);
    // The provider down (#20): a message asking for it gets a 503, as a provider out of service would answer.
    if (messages.some((message) => textOf(message.content).includes("# mock: provider down"))) {
      res.writeHead(503, { "content-type": "application/json" });
      return res.end(JSON.stringify({ error: { message: "service unavailable", type: "server_error" } }));
    }
    // Ask for a tool call only on the user's message, never again after a tool result.
    const match = last?.role === "user" ? CALL.exec(textOf(last.content)) : null;
    const toolCall = match
      ? {
          index: 0,
          id: `call_${requests.length}`,
          type: "function",
          function: { name: match[1], arguments: match[2] ?? "{}" },
        }
      : null;

    const usage = { prompt_tokens: 1234, completion_tokens: 56, total_tokens: 1290 };
    const base = { id: `chatcmpl-${requests.length}`, created: 0, model: body.model };
    const finish = toolCall ? "tool_calls" : "stop";
    const asked = messages.map((message) => textOf(message.content)).find((text) => text.includes("<project>"));
    const times = asked ? (rubricAsks.get(asked) ?? 0) + 1 : 0;
    if (asked) rubricAsks.set(asked, times);
    const reply = asked && !toolCall ? JSON.stringify(rubricDraftFor(asked, times)) : MOCK_REPLY;
    if (!body.stream) {
      const message = toolCall
        ? { role: "assistant", content: null, tool_calls: [{ ...toolCall, index: undefined }] }
        : { role: "assistant", content: reply };
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(
        JSON.stringify({
          ...base,
          object: "chat.completion",
          choices: [{ index: 0, message, finish_reason: finish }],
          usage,
        }),
      );
    }
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    const send = (data) =>
      res.write(`data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", ...data })}\n\n`);
    const delta = toolCall ? { role: "assistant", tool_calls: [toolCall] } : { role: "assistant", content: reply };
    send({ choices: [{ index: 0, delta, finish_reason: null }] });
    send({ choices: [{ index: 0, delta: {}, finish_reason: finish }] });
    send({ choices: [], usage });
    res.end("data: [DONE]\n\n");
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({ server, requests })));
}
