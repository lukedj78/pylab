// A stand-in for an OpenAI-compatible endpoint, so the eval drives the real ModelRouter path
// (AI_MODEL_DEFAULT=openai-compatible:…) with no provider, no key, no network and no cost. Same approach as Fluently.
// It answers every chat completion with a fixed reply, or with the tool call a message asks for
// (`[[call:<tool> <json input>]]`), and keeps each request so the eval can check what the agent sent to the model.
import { createServer } from "node:http";

export const MOCK_REPLY = "Hi! I'm the PyLab tutor.";
const CALL = /\[\[call:(\w+)\s*(\{.*\})?\]\]/;

const textOf = (content) =>
  typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content.map((part) => (typeof part?.text === "string" ? part.text : "")).join("")
      : "";

export function startMockOpenAI(port) {
  const requests = [];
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
    if (!body.stream) {
      const message = toolCall
        ? { role: "assistant", content: null, tool_calls: [{ ...toolCall, index: undefined }] }
        : { role: "assistant", content: MOCK_REPLY };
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
    const delta = toolCall ? { role: "assistant", tool_calls: [toolCall] } : { role: "assistant", content: MOCK_REPLY };
    send({ choices: [{ index: 0, delta, finish_reason: null }] });
    send({ choices: [{ index: 0, delta: {}, finish_reason: finish }] });
    send({ choices: [], usage });
    res.end("data: [DONE]\n\n");
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({ server, requests })));
}
