"""pylab_ai: talk to a language model from Python.

The client of PyLab's "Python for AI" track. In the exercises the model is simulated: it answers from responses
recorded in the exercise, so a call costs nothing and the same program always gets the same answer. Tests decide
whether an exercise is right, never a model. The final project's real client answers in the same shape (the contract
is ``aiResponseSchema`` in packages/contracts/src/ai.ts).

    import pylab_ai

    response = pylab_ai.complete([{"role": "user", "content": "Say hello in Italian"}])
    print(response.text)
    print(response.usage.input_tokens, response.usage.output_tokens, response.usage.cost_usd)

* ``schema=``: a JSON Schema the answer must follow; ``response.data`` holds the validated answer.
* ``tools=``: your own functions the model may ask to call; ``response.tool_calls`` lists the calls it asks for. Run
  them with ``run_tool``, send the result back with ``tool_result``, and call ``complete`` again.

Only the standard library: the same file runs in Pyodide (the browser) and in the server sandbox, which has no
network. The harness loads a fresh copy for every run and gives it the exercise's recordings with
``_use_recordings``.

In the final project of the AI exam (#20) the model is real: the harness calls ``_use_gateway`` instead, and
``complete`` sends the request to PyLab's endpoint, the only host the server sandbox may reach. The endpoint holds the
provider's key (it never enters the sandbox), charges the call to the attempt and refuses it past the attempt's cap:
``BudgetExceededError``. When the provider does not answer, ``ServiceUnavailableError``: nothing is charged and the
answer is never made up.
"""

import inspect
import json
import math

MODEL = "pylab-sim"
# USD per million tokens, input and output: a fixed table so that a call's cost can be taught. Nothing is billed.
PRICES = {MODEL: (1.0, 5.0)}
ROLES = ("system", "user", "assistant", "tool")
_JSON_TYPES = {
    "object": dict,
    "array": list,
    "string": str,
    "integer": int,
    "number": (int, float),
    "boolean": bool,
    "null": type(None),
}

_recordings = []
_next_call = 1
# The final project's endpoint and the attempt's token, or None: then the simulated model answers.
_gateway = None
# Seconds to wait for the endpoint's answer (the model's own time included).
GATEWAY_TIMEOUT = 60


class PylabAIError(Exception):
    """Something went wrong talking to the model."""


class NoRecordedResponse(PylabAIError):
    """The simulated model has no answer for this request: it only knows the requests of this exercise."""


class SchemaMismatchError(PylabAIError):
    """The model's answer does not follow the schema of the request."""


class BudgetExceededError(PylabAIError):
    """The final project's spend cap for this attempt is reached: the model is not called again in this attempt."""


class ServiceUnavailableError(PylabAIError):
    """The model service did not answer. Nothing was charged and no answer was made up: try again."""


class Usage:
    """Tokens in and out, and what the call costs (estimated from the price table)."""

    def __init__(self, input_tokens, output_tokens, cost_usd):
        self.input_tokens = input_tokens
        self.output_tokens = output_tokens
        self.cost_usd = cost_usd

    def to_dict(self):
        return {"inputTokens": self.input_tokens, "outputTokens": self.output_tokens, "costUsd": self.cost_usd}

    def __repr__(self):
        return f"Usage(input_tokens={self.input_tokens}, output_tokens={self.output_tokens}, cost_usd={self.cost_usd})"


class ToolCall:
    """The model asks to call one of your functions, by name, with these keyword arguments."""

    def __init__(self, id, name, arguments):
        self.id = id
        self.name = name
        self.arguments = arguments

    def to_dict(self):
        return {"id": self.id, "name": self.name, "arguments": self.arguments}

    def __repr__(self):
        return f"ToolCall(name={self.name!r}, arguments={self.arguments!r})"


class Response:
    """The model's answer: its text, the structured data (with a schema), the tool calls it asks for and the usage."""

    def __init__(self, model, text, data, tool_calls, usage):
        self.model = model
        self.text = text
        self.data = data
        self.tool_calls = tool_calls
        self.stop_reason = "tool_use" if tool_calls else "end_turn"
        self.usage = usage

    def to_message(self):
        """This answer as a message, to append to the conversation before sending the tool results back."""
        message = {"role": "assistant", "content": self.text}
        if self.tool_calls:
            message["tool_calls"] = [call.to_dict() for call in self.tool_calls]
        return message

    def to_dict(self):
        return {
            "model": self.model,
            "text": self.text,
            "data": self.data,
            "toolCalls": [call.to_dict() for call in self.tool_calls],
            "stopReason": self.stop_reason,
            "usage": self.usage.to_dict(),
        }

    def __repr__(self):
        return f"Response(text={self.text!r}, data={self.data!r}, tool_calls={self.tool_calls!r}, usage={self.usage!r})"


def estimate_tokens(text):
    """About four characters per token, as for English text: the same estimate on every run."""
    return math.ceil(len(text) / 4)


def cost_usd(input_tokens, output_tokens, model=MODEL):
    """What a call with these tokens costs, in US dollars, from the price table."""
    price_in, price_out = PRICES[model]
    return round((input_tokens * price_in + output_tokens * price_out) / 1_000_000, 8)


def tool_result(call, result):
    """The message that sends a function's result back to the model, for the next ``complete`` call."""
    if not isinstance(call, ToolCall):
        raise TypeError("tool_result() needs a ToolCall from response.tool_calls")
    content = result if isinstance(result, str) else json.dumps(result, ensure_ascii=False)
    return {"role": "tool", "tool_call_id": call.id, "name": call.name, "content": content}


def run_tool(call, tools):
    """Call the function the model asked for, from your ``tools`` list, with the arguments it chose."""
    if not isinstance(call, ToolCall):
        raise TypeError("run_tool() needs a ToolCall from response.tool_calls")
    for tool in tools:
        if callable(tool) and getattr(tool, "__name__", None) == call.name:
            return tool(**call.arguments)
    raise PylabAIError(f"the model asked for {call.name}(), which is not in tools")


def complete(messages, *, schema=None, tools=None):
    """Send the conversation to the model and return its answer as a ``Response``.

    ``messages`` is a list of ``{"role": ..., "content": ...}`` dictionaries (roles: system, user, assistant, tool),
    or one string as a single user message.
    """
    global _next_call
    messages = _check_messages(messages)
    if schema is not None and not isinstance(schema, dict):
        raise TypeError("schema must be a dict (a JSON Schema), like {'type': 'object', 'properties': {...}}")
    specs = _tool_specs(tools)
    if _gateway is not None:
        return _complete_live(messages, schema, specs)
    recorded = _find(messages[-1], {spec["name"] for spec in specs})
    if recorded is None:
        raise NoRecordedResponse(_no_response_message(messages[-1], bool(specs)))

    data = None
    text = recorded.get("text")
    # An answer that only calls functions has no structured data yet: it comes after the tool results.
    only_calls = bool(recorded.get("toolCalls")) and text is None and "data" not in recorded
    if schema is not None and not only_calls:
        if "data" in recorded:
            data = _copy(recorded["data"])
        else:
            try:
                data = json.loads(text or "")
            except ValueError:
                raise SchemaMismatchError("the model did not answer with JSON, so it cannot follow your schema") from None
        problem = _schema_problem(data, schema, "answer")
        if problem:
            raise SchemaMismatchError(f"the model's answer does not follow your schema: {problem}")
        if text is None:
            text = json.dumps(data, ensure_ascii=False)
    elif text is None:
        text = "" if "data" not in recorded else json.dumps(recorded["data"], ensure_ascii=False)

    calls = []
    for call in recorded.get("toolCalls") or ():
        calls.append(ToolCall(f"call_{_next_call}", call["name"], _copy(call["arguments"])))
        _next_call += 1

    input_tokens = 0
    for message in messages:
        input_tokens += 4 + estimate_tokens(message["content"])
        if message.get("tool_calls"):
            input_tokens += estimate_tokens(_dumps(message["tool_calls"]))
    if schema is not None:
        input_tokens += estimate_tokens(_dumps(schema))
    if specs:
        input_tokens += estimate_tokens(_dumps(specs))
    output_tokens = estimate_tokens(text) + sum(4 + estimate_tokens(_dumps(c.arguments)) for c in calls)
    usage = Usage(input_tokens, output_tokens, cost_usd(input_tokens, output_tokens))
    return Response(MODEL, text, data, calls, usage)


def _use_recordings(recordings):
    """Called by the harness before the learner's code runs: the exercise's recorded responses."""
    global _recordings
    _recordings = list(recordings or ())


def _use_gateway(url, token):
    """Called by the harness in the AI exam's final project: the real model, through PyLab's endpoint."""
    global _gateway
    _gateway = (url, token)


def _complete_live(messages, schema, specs):
    """One call to the real model through PyLab's endpoint, answered in the same shape as the simulated one."""
    import urllib.error
    import urllib.request

    url, token = _gateway
    body = _dumps({"messages": messages, "schema": schema, "tools": specs}).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={"content-type": "application/json", "authorization": f"Bearer {token}"},
    )
    try:
        with urllib.request.urlopen(request, timeout=GATEWAY_TIMEOUT) as reply:
            answer = json.loads(reply.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        raise _gateway_error(error) from None
    except (urllib.error.URLError, OSError, ValueError):
        raise ServiceUnavailableError(
            "the model service did not answer: nothing was charged and no answer was made up. Try again"
        ) from None
    data = answer.get("data")
    if schema is not None:
        problem = _schema_problem(data, schema, "answer")
        if problem:
            raise SchemaMismatchError(f"the model's answer does not follow your schema: {problem}")
    calls = [ToolCall(call["id"], call["name"], call["arguments"]) for call in answer.get("toolCalls") or ()]
    usage = answer.get("usage") or {}
    return Response(
        answer.get("model") or "",
        answer.get("text") or "",
        data,
        calls,
        Usage(usage.get("inputTokens", 0), usage.get("outputTokens", 0), usage.get("costUsd", 0)),
    )


def _gateway_error(error):
    """The endpoint's refusal as the error a learner can act on."""
    code = None
    try:
        code = json.loads(error.read().decode("utf-8")).get("error")
    except (ValueError, OSError, AttributeError):
        pass
    if error.code == 402 or code == "cap_reached":
        return BudgetExceededError(
            "the spend cap of this attempt is reached: the model cannot be called again in this attempt"
        )
    if error.code in (401, 403):
        return PylabAIError("this attempt can no longer call the model: it was handed in or its time is over")
    if error.code == 400:
        return PylabAIError(f"the model service refused the request ({code or 'bad request'}): check what you send")
    return ServiceUnavailableError(
        "the model service did not answer: nothing was charged and no answer was made up. Try again"
    )


def _dumps(value):
    # Only the type's name for what JSON cannot hold: a repr would carry an address, whose length differs by runner.
    return json.dumps(value, ensure_ascii=False, default=lambda o: type(o).__name__)


def _copy(value):
    """A deep copy of recorded JSON, so changing an answer never changes the next one."""
    return json.loads(json.dumps(value))


def _same_json(a, b):
    """Equal as JSON values: true is not 1, and 1 is 1.0."""
    return isinstance(a, bool) == isinstance(b, bool) and a == b


def _check_messages(messages):
    if isinstance(messages, str):
        messages = [{"role": "user", "content": messages}]
    if not isinstance(messages, (list, tuple)) or not messages:
        raise TypeError("messages must be a non-empty list of {'role': ..., 'content': ...} dictionaries")
    for i, message in enumerate(messages):
        if not isinstance(message, dict):
            raise TypeError(f"messages[{i}] must be a dict like {{'role': 'user', 'content': '...'}}")
        role = message.get("role")
        if role not in ROLES:
            raise ValueError(f"messages[{i}] has role {role!r}: use one of {', '.join(ROLES)}")
        if not isinstance(message.get("content"), str):
            raise TypeError(f"messages[{i}]['content'] must be a string")
    return list(messages)


def _tool_specs(tools):
    if tools is None:
        return []
    if not isinstance(tools, (list, tuple)):
        raise TypeError("tools must be a list of your functions")
    specs = []
    for tool in tools:
        if not callable(tool) or not isinstance(getattr(tool, "__name__", None), str):
            raise TypeError("each tool must be one of your functions (def name(...): ...)")
        try:
            parameters = list(inspect.signature(tool).parameters)
        except (TypeError, ValueError):
            parameters = []
        specs.append({"name": tool.__name__, "description": (tool.__doc__ or "").strip(), "parameters": parameters})
    return specs


def _find(last, offered):
    role = last["role"]
    content = last["content"].casefold()
    for recording in _recordings:
        match = recording.get("match") or {}
        if role != match.get("role", "user"):
            continue
        if match.get("tool") is not None and last.get("name") != match["tool"]:
            continue
        if not all(word.casefold() in content for word in match.get("contains") or ()):
            continue
        response = recording.get("response") or {}
        # A response that calls a function answers only a request that offers it.
        if any(call["name"] not in offered for call in response.get("toolCalls") or ()):
            continue
        return response
    return None


def _no_response_message(last, has_tools):
    message = (
        f"the simulated model has no recorded answer for this request (last message from {last['role']!r}). "
        "In the exercises it only answers the requests the exercise expects: read the task again and check your prompt"
    )
    if not has_tools:
        message += ", and pass tools=[...] if the model should call one of your functions"
    return message + "."


def _schema_problem(value, schema, where):
    """The first place where ``value`` breaks ``schema`` (a subset of JSON Schema), or None."""
    if "enum" in schema and not any(_same_json(value, option) for option in schema["enum"]):
        return f"{where} is {value!r}, expected one of {schema['enum']!r}"
    expected = schema.get("type")
    if expected is not None:
        names = expected if isinstance(expected, list) else [expected]
        if not any(_is_type(value, name) for name in names):
            return f"{where} is {type(value).__name__}, expected {' or '.join(names)}"
    if isinstance(value, dict):
        properties = schema.get("properties") or {}
        for key in schema.get("required") or ():
            if key not in value:
                return f"{where} has no {key!r}"
        if schema.get("additionalProperties") is False:
            for key in value:
                if key not in properties:
                    return f"{where} has {key!r}, which the schema does not allow"
        for key, sub in properties.items():
            if key in value and isinstance(sub, dict):
                problem = _schema_problem(value[key], sub, f"{where}[{key!r}]")
                if problem:
                    return problem
    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            return f"{where} has {len(value)} items, expected at least {schema['minItems']}"
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            return f"{where} has {len(value)} items, expected at most {schema['maxItems']}"
        if isinstance(schema.get("items"), dict):
            for i, item in enumerate(value):
                problem = _schema_problem(item, schema["items"], f"{where}[{i}]")
                if problem:
                    return problem
    if isinstance(value, str):
        if "minLength" in schema and len(value) < schema["minLength"]:
            return f"{where} is shorter than {schema['minLength']} characters"
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            return f"{where} is longer than {schema['maxLength']} characters"
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            return f"{where} is {value!r}, below the minimum {schema['minimum']!r}"
        if "maximum" in schema and value > schema["maximum"]:
            return f"{where} is {value!r}, above the maximum {schema['maximum']!r}"
    return None


def _is_type(value, name):
    kind = _JSON_TYPES.get(name)
    if kind is None:
        return False
    # In JSON, true is not a number and 1.0 is not an integer.
    if isinstance(value, bool) and name not in ("boolean",):
        return False
    return isinstance(value, kind)
