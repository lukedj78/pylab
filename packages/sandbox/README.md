# @pylab/sandbox

Runs a learner's Python code and the item's tests behind one port, `SandboxRunner`, with two adapters:

| Adapter | Entry | Where it runs | Used for | Hidden tests |
|---|---|---|---|---|
| Pyodide | `@pylab/sandbox/browser` | Web Worker in the learner's browser | practice | never |
| Vercel Sandbox | `@pylab/sandbox/server` | fresh microVM in `fra1`, network `deny-all` | placement test, exams, author console | yes |

Both adapters run the same Python harness (`src/harness/harness.py`), so code is graded the same way in practice and in exams. Pages, jobs and agents depend on the port only (same pattern as `billing`), so the provider can change without touching them.

## Using it

Server (inside `services`, the only domain door):

```ts
import { createServerRunner, toPublicResult, vercelSandboxClient } from "@pylab/sandbox/server";

const runner = createServerRunner({ client: vercelSandboxClient() }); // fra1, deny-all, 5 s, 128 MB
const result = await runner.run({ code, tests: item.hiddenTests });
// Store `result` in code_submissions; send only the public view to the browser.
return toPublicResult(result);
```

`toPublicResult` keeps per-test pass/fail, the program's own output and the learner's own error. It drops test messages and anything printed while tests ran, because both can reveal expected values.

Browser (practice):

```ts
import { createPyodideRunner, fromWebWorker, PYODIDE_CDN } from "@pylab/sandbox/browser";

const runner = createPyodideRunner({
  createWorker: () =>
    fromWebWorker(new Worker(new URL("@pylab/sandbox/browser/worker", import.meta.url), { type: "module" })),
  indexURL: PYODIDE_CDN, // self-host under /pyodide/ in production to keep the CSP strict
});
await runner.warmup(); // downloads and boots Pyodide (about 2 s)
const result = await runner.run({ code, tests: item.practiceTests });
```

Development without Vercel credentials: `localProcessClient()` runs the harness with a local `python3`. It has no VM and no network isolation, and it throws if `NODE_ENV=production`.

## Trusted runner (content checks)

`createTrustedRunner({ client })` (`@pylab/sandbox/server`) runs code PyLab writes itself, never a learner's: reference solutions, starting code, buggy programs and lesson examples, when content is checked before and after it is published (#7, `checkContent` in `@pylab/services`). Same harness, same limits and same results as the server sandbox, but no microVM: the client is a plain Python process with an empty environment (`localProcessClient` in development and CI). It also scans programs for their constructs with the harness's own `ast` rules (`constructs(sources)`, `null` for a program that does not parse), without running them.

Learner code always goes to the sandbox above. The trusted runner relies on the code being ours: the harness's audit hook and limits still apply, but nothing isolates the process from the machine.

## Writing tests (authors)

Two kinds of tests, as in `@pylab/curriculum`.

**Output cases** (`cases`): the program runs once per case, from scratch, with the case's stdin, and its stdout must match. Run conventions shared with the curriculum:

- `input("prompt")` never writes its prompt, so learners can write prompts without breaking tests.
- Outputs are compared after `normalizeOutput`: trailing spaces on each line and trailing empty lines are ignored, nothing else (leading spaces, inner empty lines and case still count).

The comparison happens in TypeScript: expected outputs never enter the Python process, so learner code cannot see or forge them. This is the safest format for exams.

```ts
await runner.run({ code, cases: item.tests.map((t) => ({ name: t.name, stdin: t.stdin, stdout: t.stdout })) });
```

**Required constructs** (`requires`): the constructs the learner's code must use, an item's `requires` (for example `["open", "with", "append_mode"]` in a file exercise, so that printing the expected text without writing the file does not pass). The harness finds them with Python's `ast` in the source text, before the code runs, with the same rules as `packages/curriculum/test/harness.py` (which checks the reference solutions; keep the two in sync). A run that misses any of them lists them in `missing` and is never `allPassed`, even when every test is green; a name the harness does not know is always missing. `pnpm items:eval` runs every reference solution with its `requires`.

```ts
await runner.run({ code, cases, requires: ["open", "with"] }); // result.missing: ["with"] if the code never uses with
```

**Test functions** (`tests`): plain functions named plain functions named `test_*`, run in definition order. The learner's module is importable as `solution` (and runs with `__name__ == "solution"`, so its `if __name__ == "__main__":` block does not run). Prefer the helpers to bare `assert ... == ...`:

```python
from solution import word_count

def test_counts_words():
    expect_equal(word_count("a b a"), {"a": 2, "b": 1})

def test_empty_string():
    expect_equal(word_count(""), {})

def test_rejects_none():
    expect_raises(TypeError, word_count, None)
```

- `expect_equal(actual, expected)` compares builtin types strictly (`3.0` is not `3`, and an object with a rigged `__eq__` does not pass).
- `expect_close(actual, expected, rel_tol=..., abs_tol=...)` for floats.
- `expect_raises(ExcType, fn, *args)`.
- `stdin` in the request feeds `input()`.

A run is `allPassed` only when the code ran, the tests loaded, there is at least one test and every test passed.

## The simulated model (`pylab_ai`)

Both adapters ship `src/harness/pylab_ai.py` next to the harness, and the harness installs a fresh copy as `pylab_ai` before every run (and every output case). It answers only from the request's `ai` recordings (an AI exercise's recorded responses, contract in `@pylab/contracts`), with the standard library only and no network: the same request gets the same response on both runners, and a request with no recording raises `NoRecordedResponse`. How to record answers for an exercise: [docs/ai-recordings.md](../../docs/ai-recordings.md).

```ts
await runner.run({ code, cases, ai: item.ai });
```

### The real model, for the AI exam's final project (#20)

Only the AI exam's final project calls a real model. The service passes `aiGateway: { url, token }` to the server runner: the VM's network policy then allows that one host (`{ allow: [host] }` instead of `deny-all`), the audit hook lets a socket reach only that host and port, and `pylab_ai.complete()` posts the request to PyLab's endpoint (`/api/ai-project/complete`) with the token. The token is signed for one attempt and one run, and lives five minutes; the endpoint refuses it once the project is handed in. The provider key stays on the server: the VM's environment holds none. Past the attempt's cap the endpoint answers 402 and `pylab_ai` raises `BudgetExceededError`; a provider that does not answer gives `ServiceUnavailableError`, and nothing is charged. A run with a gateway waits up to `AI_GATEWAY_WAIT_MS` more for the model (the CPU limit is unchanged). `gatewayHost()` accepts `https` only (plain `http` for `127.0.0.1` and `localhost`, local tests).

```ts
await runner.run({ code, stdin }, { aiGateway: { url: "https://pylab.example/api/ai-project/complete", token } });
```

## Limits and what the harness blocks

| Limit | Server | Browser |
|---|---|---|
| Time (code + all tests) | 5 s: harness timer, CPU rlimit, SIGKILL 2 s later | 5 s: the worker is terminated and recreated |
| Memory | 128 MB address space (`RLIMIT_AS`, Python itself uses about 35 MB). Linux only: the local runner on macOS cannot cap memory, so those two tests run only on Linux and in the live suite | not capped (WebAssembly heap) |
| Output | 64 KB stdout, 64 KB stderr | same |
| Network | `deny-all` at the VM (the AI exam's project: PyLab's host only), plus the audit hook | audit hook, `js` and `pyodide.http` blocked |
| Threads and `asyncio` | yes: 4 MB thread stacks and one malloc arena (`MALLOC_ARENA_MAX=1`) so threads fit in 128 MB; the run waits for non-daemon threads as Python does at exit, and a thread that never ends hits the 5 s limit | no: `asyncio.run` needs WebAssembly stack switching and threads never start, so items that use them declare `runner: "server"` (#163) |

A Python audit hook (which learner code cannot remove) refuses: process creation (`os.system`, `subprocess`, `os.fork`, `os.exec*`, `os.kill`), sockets and DNS, `ctypes`/`cffi`, heap walking (`gc.get_objects` and friends), `sys.settrace`/`setprofile`, raising its own `rlimit`s, and opening anything under `/proc`, `/sys` or `/dev` (except `/dev/null`). The request file, with the hidden tests, is read and deleted before learner code runs, and the code runs in a separate `work/` directory.

Statuses: `ok` (ran to the end; tests may still fail), `error` (exception or syntax error, with a traceback of the learner's frames only), `timeout`, `memory`, `crashed` (no trustworthy result: the process exited early or the output was tampered with).

### Known limit

Output cases are compared outside Python and are not affected. Test functions run in the same interpreter as the learner's code. The isolation boundary is the microVM, not the harness, and the result line carries a random per-run nonce, so a forged line printed by learner code is ignored. A determined learner could still reach the nonce by walking interpreter frames, which we do not block because `traceback`, `logging` and `inspect` need them. If exam results ever need to resist that, the next step is comparing outputs in a second process that never runs learner code (tests become "call + expected value" cases). For an invite-only beta this is accepted.

## Configuration to add in `@pylab/config`

`readSandboxEnv()` should validate:

- `SANDBOX_PROVIDER`: `vercel` (default on Vercel) or `local` (development only).
- On Vercel the SDK authenticates with `VERCEL_OIDC_TOKEN`; elsewhere set `VERCEL_TEAM_ID`, `VERCEL_PROJECT_ID`, `VERCEL_TOKEN` and pass them to `vercelSandboxClient(credentials)`.
- Optional overrides for the limits (`SANDBOX_TIMEOUT_MS`, `SANDBOX_MEMORY_MB`), still capped by the schema.

Per-person daily caps on server runs belong in `services` (rate-limit table), not here.

## Tests

```sh
pnpm --filter @pylab/sandbox test        # harness, core, server runner with a fake client and with local python3, Pyodide in a worker thread
pnpm --filter @pylab/sandbox test:live   # the same security suite against real Vercel Sandbox (needs credentials)
```

The security suite (`test/support/security-suite.ts`) runs against every adapter: `while True`, a loop that swallows every exception, `import os; os.system(...)`, `subprocess`, sockets, `urllib`, `ctypes`, heap walking, a forged result line, and on the server memory caps, reading the hidden tests from disk, `/proc`, `os._exit` and raising rlimits. The live run also checks with `curl` that the VM itself has no network.

The item bank's eval (`pnpm items:eval`, in CI on every PR) runs every code item's reference solution against its tests on both adapters: Pyodide in a Node worker and the server runner with the local client (same harness and limits as Vercel Sandbox, no credentials). `packages/curriculum/scripts/items-batch.ts` pipes the items as JSON to `scripts/run-batch.ts`, which prints a per-module table and the failing ids with runner, status and passed tests, never a program or an output, and exits 1 on any failure.

After editing `harness.py`, run `pnpm --filter @pylab/sandbox gen:harness`; a test fails if the embedded copy drifts.

## Measuring the confirmation time

Every "right" in practice is confirmed in the server sandbox (#6). `node packages/curriculum/scripts/items-batch.ts | node packages/sandbox/scripts/measure-confirmation.ts [count]` runs the reference solutions one after the other through the production runner and prints the p50, p95 and worst time of a whole confirmation and of the sandbox start alone. With `SANDBOX_PROVIDER=vercel` (and the Vercel credentials) it measures real Vercel Sandbox, and each run counts against the plan's monthly allowance; the default is the local python3, a floor without the microVM.
