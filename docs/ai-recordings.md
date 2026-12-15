# Recording the model's answers for an AI exercise

The exercises of the "Python for AI" track (A2–A4) talk to a language model through `pylab_ai`. In the exercises the
model is **simulated**: it answers from responses recorded in the exercise, so a call costs nothing, never touches the
network and always gives the same answer (PRD Decisions 8, issue #231). Whether the exercise is right is decided by its
tests, never by a model. Only the final project of the AI exam uses a real model (#235), through the same `pylab_ai`
interface and the same response contract.

## What the learner writes

```python
import pylab_ai

response = pylab_ai.complete(
    [{"role": "user", "content": f"Classify this review: {review}"}],
    schema={"type": "object", "properties": {"label": {"enum": ["positive", "negative"]}}, "required": ["label"]},
)
print(response.data["label"])
print(response.usage.input_tokens, response.usage.output_tokens, response.usage.cost_usd)
```

- `complete(messages, *, schema=None, tools=None)` returns a `Response` with `text`, `data` (the answer validated
  against `schema`, else `None`), `tool_calls`, `stop_reason` (`end_turn` or `tool_use`) and `usage` (tokens in and out,
  and `cost_usd` from the fixed price table in `pylab_ai.PRICES`: 1 $ in, 5 $ out per million tokens). `messages` can
  also be one string, as a single user message.
- `schema` is a subset of JSON Schema: `type`, `properties`, `required`, `additionalProperties: false`, `items`, `enum`,
  `minimum`/`maximum`, `minLength`/`maxLength`, `minItems`/`maxItems`. An answer that does not follow it raises
  `SchemaMismatchError`.
- `tools` is a list of the learner's own functions. When the model asks to call one, `response.tool_calls` lists the
  calls; `pylab_ai.run_tool(call, tools)` runs one, `pylab_ai.tool_result(call, value)` builds the message that sends
  its result back, and `response.to_message()` is the model's turn to keep in the conversation:

  ```python
  messages = [{"role": "user", "content": "What is the weather in Rome?"}]
  response = pylab_ai.complete(messages, tools=[get_weather])
  messages.append(response.to_message())
  for call in response.tool_calls:
      messages.append(pylab_ai.tool_result(call, pylab_ai.run_tool(call, [get_weather])))
  final = pylab_ai.complete(messages, tools=[get_weather])
  ```

- A request that no recording answers raises `NoRecordedResponse`: the simulated model never makes an answer up. The
  learner sees it like any other error, on their own line, explained in plain words (`AI_ERRORS` in `@pylab/feedback`).

## Recording the answers

A code item (and a lesson's runnable example) takes an `ai` list of recordings, the contract `aiRecordingSchema` in
`packages/contracts/src/ai.ts`. Each recording says which request it answers and what the model says:

```ts
ai: [
  { match: { contains: ["classify", "love"] }, response: { data: { label: "positive" } } },
  { match: { contains: ["classify", "broke"] }, response: { data: { label: "negative" } } },
  { match: { contains: ["weather"] }, response: { toolCalls: [{ name: "get_weather", arguments: { city: "Rome" } }] } },
  { match: { role: "tool", tool: "get_weather" }, response: { text: "It is sunny in Rome today." } },
],
```

- **Matching** looks at the request's **last message**. `role` is `user` (the default) or `tool` (a function's result,
  with `tool` naming the function); `contains` lists words the message must contain, case-insensitive. The first
  recording that matches answers. A recording that calls a function answers only a request that offers it in `tools`.
- **The answer** has `text`, `data` (the structured answer, checked against the learner's schema; its JSON is the
  text when no text is recorded) and/or `toolCalls`. Usage is computed, not recorded: about four characters per token.
- Tool call ids are `call_1`, `call_2`, … in the order of the run's calls, and every run (and every output case)
  starts from a fresh module, so the same program always prints the same thing.

`AI_FIXTURE_ITEM` in `packages/curriculum/src/ai-fixture.ts` is a complete example.

## What recordings must not reveal

Recordings are **public**: they travel with the exercise to the browser, which runs the code with Pyodide. So:

- Match on the words of the task and on a few words of the data (`"broke"`), never on a whole hidden test input
  (`"It broke after a week"`). Every recording should be one a visible test already needs: hidden tests feed new
  inputs that the same recordings answer, so the public content shows no answer that only a hidden test asks for.
- Never put a line of the reference solution in a recording (a hint like `print(response.data["label"])`).
- The model's answers themselves are public by design: the learner sees them on every run.

`aiRecordingLeaks(item)` in `@pylab/curriculum` checks both rules, and a test runs it on every bank. Write tests that
check structure and behaviour (the label printed, the function called, the loop stopping), not a free text that only
the recording makes right.

## Checking an exercise

- `pnpm items:eval` runs every reference solution with its recordings on Pyodide and on the server sandbox.
- `packages/sandbox/test/support/ai-suite.ts` runs the same requests on both runners and expects the same answers.
