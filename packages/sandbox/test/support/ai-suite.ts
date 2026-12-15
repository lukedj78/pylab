import { type AiRecording, aiResponseSchema } from "@pylab/contracts";
import { describe, expect, it } from "vitest";
import type { SandboxRunner } from "../../src/types.ts";

/** An exercise's recordings: a classifier with a schema, and a weather question answered through a learner's function. */
export const RECORDINGS: AiRecording[] = [
  {
    match: { contains: ["classify", "review"] },
    response: { data: { label: "positive", confidence: 0.9 } },
  },
  {
    match: { contains: ["weather"] },
    response: { toolCalls: [{ name: "get_weather", arguments: { city: "Rome" } }] },
  },
  {
    match: { role: "tool", tool: "get_weather", contains: ["sunny"] },
    response: { text: "It is sunny in Rome today." },
  },
  { match: { contains: ["hello"] }, response: { text: "Ciao!" } },
];

const SCHEMA = `{"type": "object", "properties": {"label": {"enum": ["positive", "negative"]}, "confidence": {"type": "number"}}, "required": ["label"]}`;

/**
 * What `pylab_ai` must do the same way on every runner (#231): same request, same response, with the exact same text,
 * data, tool calls and usage, so an exercise checked in the browser is checked the same way on the server.
 */
export function aiSuite(name: string, getRunner: () => SandboxRunner) {
  const run = (code: string, extra: { stdin?: string; ai?: AiRecording[] } = {}) =>
    getRunner().run({ code, ai: RECORDINGS, ...extra });

  describe(`${name}: simulated model`, () => {
    it("answers with recorded text, and reports tokens and cost", async () => {
      const result = await run(
        "import pylab_ai\n" +
          "r = pylab_ai.complete([{'role': 'user', 'content': 'Say hello in Italian'}])\n" +
          "print(r.text, r.model, r.stop_reason)\n" +
          "print(r.usage.input_tokens, r.usage.output_tokens, r.usage.cost_usd)\n",
      );
      expect(result.error).toBeNull();
      expect(result.stdout).toBe("Ciao! pylab-sim end_turn\n9 2 1.9e-05\n");
    });

    it("validates a structured answer against the learner's schema", async () => {
      const result = await run(
        "import pylab_ai\n" +
          `schema = ${SCHEMA}\n` +
          "r = pylab_ai.complete('Classify this review: great phone', schema=schema)\n" +
          "print(r.data['label'], r.data['confidence'], r.text)\n",
      );
      expect(result.error).toBeNull();
      expect(result.stdout).toBe('positive 0.9 {"label": "positive", "confidence": 0.9}\n');
    });

    it("refuses an answer that does not follow the schema, with a clear error", async () => {
      const result = await run(
        "import pylab_ai\n" +
          "schema = {'type': 'object', 'properties': {'label': {'enum': ['good', 'bad']}}}\n" +
          "pylab_ai.complete('Classify this review: great phone', schema=schema)\n",
      );
      expect(result.status).toBe("error");
      expect(result.error).toMatchObject({ type: "SchemaMismatchError", line: 3 });
      expect(result.error?.message).toContain("expected one of ['good', 'bad']");
    });

    it("asks to call the learner's function, and answers from its result", async () => {
      const result = await run(
        "import pylab_ai\n" +
          "def get_weather(city):\n" +
          "    return f'sunny, 21 degrees in {city}'\n" +
          "messages = [{'role': 'user', 'content': 'What is the weather in Rome?'}]\n" +
          "r = pylab_ai.complete(messages, tools=[get_weather])\n" +
          "print(r.stop_reason, r.tool_calls)\n" +
          "messages.append(r.to_message())\n" +
          "for call in r.tool_calls:\n" +
          "    messages.append(pylab_ai.tool_result(call, pylab_ai.run_tool(call, [get_weather])))\n" +
          "final = pylab_ai.complete(messages, tools=[get_weather])\n" +
          "print(final.stop_reason, final.text, final.usage.input_tokens)\n",
      );
      expect(result.error).toBeNull();
      expect(result.stdout).toBe(
        "tool_use [ToolCall(name='get_weather', arguments={'city': 'Rome'})]\n" +
          "end_turn It is sunny in Rome today. 61\n",
      );
    });

    it("never makes an answer up: a request with no recording raises NoRecordedResponse on the learner's line", async () => {
      const result = await run("import pylab_ai\n\npylab_ai.complete('Write me a poem')\n");
      expect(result.status).toBe("error");
      expect(result.error).toMatchObject({ type: "NoRecordedResponse", line: 3 });
      expect(result.error?.message).toContain("no recorded answer");
      expect(result.error?.traceback).toContain('File "main.py", line 3');
      expect(result.error?.traceback).not.toContain("pylab_ai.py");
    });

    it("does not call a function the request does not offer", async () => {
      const result = await run("import pylab_ai\npylab_ai.complete('What is the weather in Rome?')\n");
      expect(result.error?.type).toBe("NoRecordedResponse");
      expect(result.error?.message).toContain("tools=[...]");
    });

    it("has no recordings unless the request gives them", async () => {
      const result = await run("import pylab_ai\npylab_ai.complete('Say hello')\n", { ai: [] });
      expect(result.error?.type).toBe("NoRecordedResponse");
      const bare = await getRunner().run({ code: "import pylab_ai\nprint(pylab_ai.MODEL)" });
      expect(bare.stdout).toBe("pylab-sim\n");
    });

    it("gives the same answer to the same request even after the program changes an answer", async () => {
      const result = await run(
        "import pylab_ai\n" +
          "r = pylab_ai.complete('Classify this review: nice', schema={'type': 'object'})\n" +
          "r.data['label'] = 'changed'\n" +
          "print(pylab_ai.complete('Classify this review: nice', schema={'type': 'object'}).data['label'])\n" +
          "print(pylab_ai._schema_problem(True, {'enum': [1]}, 'answer') is not None)\n",
      );
      expect(result.stdout).toBe("positive\nTrue\n");
    });

    it("starts every run from a fresh module", async () => {
      const tamper = await run(
        "import pylab_ai\npylab_ai._recordings.clear()\npylab_ai.complete = lambda *a, **k: 'forged'\nprint('done')",
      );
      expect(tamper.stdout).toBe("done\n");
      const after = await run("import pylab_ai\nprint(pylab_ai.complete('hello').text)");
      expect(after.stdout).toBe("Ciao!\n");
    });

    it("gives each output case its own module: call ids restart, answers do not leak between cases", async () => {
      const code =
        "import pylab_ai\n" +
        "def get_weather(city):\n    return 'sunny'\n" +
        "r = pylab_ai.complete(input(), tools=[get_weather])\n" +
        "print([c.id for c in r.tool_calls], r.text)\n";
      const result = await getRunner().run({
        code,
        ai: RECORDINGS,
        cases: [
          { name: "first", stdin: "weather in Rome?\n", stdout: "['call_1'] \n" },
          { name: "second", stdin: "weather in Milan?\n", stdout: "['call_1'] \n" },
          { name: "third", stdin: "hello\n", stdout: "[] Ciao!\n" },
        ],
      });
      expect(result.tests.map((t) => [t.name, t.passed])).toEqual([
        ["first", true],
        ["second", true],
        ["third", true],
      ]);
      expect(result.allPassed).toBe(true);
    });

    it("answers in the shape of the response contract", async () => {
      const result = await run(
        "import json, pylab_ai\n" +
          "def get_weather(city):\n    return 'sunny'\n" +
          `print(json.dumps(pylab_ai.complete('Classify this review: ok', schema=${SCHEMA}).to_dict()))\n` +
          "print(json.dumps(pylab_ai.complete('weather?', tools=[get_weather]).to_dict()))\n" +
          "print(json.dumps(pylab_ai.complete('hello').to_dict()))\n",
      );
      expect(result.error).toBeNull();
      const responses = result.stdout
        .trim()
        .split("\n")
        .map((line) => aiResponseSchema.parse(JSON.parse(line)));
      expect(responses.map((r) => r.stopReason)).toEqual(["end_turn", "tool_use", "end_turn"]);
      expect(responses[1]?.toolCalls).toEqual([{ id: "call_1", name: "get_weather", arguments: { city: "Rome" } }]);
    });
  });
}
