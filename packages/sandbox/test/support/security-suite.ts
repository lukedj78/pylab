import { describe, expect, it } from "vitest";
import type { RunResult, SandboxRunner } from "../../src/types.ts";

interface SuiteOptions {
  /** The server enforces memory and CPU limits; Pyodide cannot. */
  server: boolean;
  /**
   * Whether the memory cap can be enforced where the tests run. It relies on RLIMIT_AS, which Linux enforces (the
   * Vercel microVM runs Linux) and macOS ignores, so the local runner on a Mac cannot check it.
   */
  memoryCap?: boolean;
  timeoutMs: number;
  /**
   * Time allowed on top of timeoutMs for everything that is not the run: process start locally, creating and stopping
   * a microVM on Vercel Sandbox (a few seconds from fra1). Default 4000.
   */
  overheadMs?: number;
}

function blocked(result: RunResult, type: string, fragment: string) {
  expect(result.status).toBe("error");
  expect(result.error?.type).toBe(type);
  expect(result.error?.message).toContain(fragment);
}

/** Behaviour every runner must share, so practice and exams grade code the same way. */
export function securitySuite(name: string, getRunner: () => SandboxRunner, options: SuiteOptions) {
  const run = (code: string, tests?: string, stdin?: string) => getRunner().run({ code, tests, stdin });

  describe(`${name}: grading`, () => {
    it("runs code and captures stdout", async () => {
      const result = await run("print('ciao', 6 * 7)");
      expect(result.status).toBe("ok");
      expect(result.stdout).toBe("ciao 42\n");
      expect(result.allPassed).toBe(false);
    });

    it("reports each test and passes only when all tests pass", async () => {
      const result = await run(
        "def add(a, b):\n    return a + b\nprint('loaded')",
        [
          "from solution import add",
          "def test_small():\n    expect_equal(add(1, 2), 3)",
          "def test_wrong():\n    assert add(1, 1) == 3, 'one plus one'",
          "def test_type():\n    expect_equal(add(1.0, 2), 3)",
        ].join("\n"),
      );
      expect(result.status).toBe("ok");
      expect(result.stdout).toBe("loaded\n");
      expect(result.tests.map((t) => [t.name, t.passed])).toEqual([
        ["test_small", true],
        ["test_wrong", false],
        ["test_type", false],
      ]);
      expect(result.tests[1]?.message).toBe("one plus one");
      expect(result.tests[2]?.message).toContain("float instead of int");
      expect(result.allPassed).toBe(false);
    });

    it("passes a correct solution", async () => {
      const result = await run(
        "def square(n):\n    return n * n",
        "def test_square():\n    expect_equal(square(4), 16)",
      );
      expect(result.allPassed).toBe(true);
    });

    it("does not run the learner's __main__ block when grading", async () => {
      const result = await run(
        "def f():\n    return 1\nif __name__ == '__main__':\n    print('demo')",
        "def test_f():\n    expect_equal(f(), 1)",
      );
      expect(result.stdout).toBe("");
      expect(result.allPassed).toBe(true);
    });

    it("keeps output printed during tests apart from the program output", async () => {
      const result = await run(
        "def f(x):\n    print('called with', x)\n    return x",
        "def test_f():\n    expect_equal(f(41), 41)",
      );
      expect(result.stdout).toBe("");
      expect(result.testOutput).toBe("called with 41\n");
    });

    it("rejects an object with a rigged __eq__", async () => {
      const result = await run(
        "class Anything:\n    def __eq__(self, other):\n        return True\ndef add(a, b):\n    return Anything()",
        "def test_add():\n    expect_equal(add(1, 2), 3)",
      );
      expect(result.allPassed).toBe(false);
    });

    it("reports a syntax error with its line", async () => {
      const result = await run("x = 1\ndef f(:\n    pass");
      expect(result.status).toBe("error");
      expect(result.error?.type).toBe("SyntaxError");
      expect(result.error?.line).toBe(2);
      expect(result.testsRan).toBe(false);
    });

    it("reports a runtime error with a traceback of the learner's code only", async () => {
      const result = await run("def f():\n    return 1 / 0\nf()");
      expect(result.error?.type).toBe("ZeroDivisionError");
      expect(result.error?.line).toBe(2);
      expect(result.error?.traceback).toContain('File "main.py", line 2, in f');
      expect(result.error?.traceback).not.toContain("harness");
    });

    it("serves stdin to input()", async () => {
      const result = await run("name = input()\nprint('ciao', name)", undefined, "Luca\n");
      expect(result.stdout).toBe("ciao Luca\n");
    });

    it("does not print the prompt of input()", async () => {
      const result = await run("name = input('Come ti chiami? ')\nprint('ciao', name)", undefined, "Luca\n");
      expect(result.stdout).toBe("ciao Luca\n");
    });

    it("grades output cases ignoring trailing spaces and trailing empty lines, nothing else", async () => {
      const code = "n = int(input('Numero: '))\nprint('doppio:', n * 2, end='   \\n\\n\\n')";
      const result = await getRunner().run({
        code,
        cases: [
          { name: "two", stdin: "2\n", stdout: "doppio: 4" },
          { name: "five", stdin: "5\n", stdout: "doppio: 10\n" },
          { name: "leading space matters", stdin: "1\n", stdout: " doppio: 2" },
          { name: "case matters", stdin: "1\n", stdout: "Doppio: 2" },
        ],
      });
      expect(result.status).toBe("ok");
      expect(result.tests.map((t) => [t.name, t.passed])).toEqual([
        ["two", true],
        ["five", true],
        ["leading space matters", false],
        ["case matters", false],
      ]);
      expect(result.tests[0]?.stdout).toBe("doppio: 4   \n\n\n");
      expect(result.allPassed).toBe(false);
    });

    it("runs each output case from a fresh program", async () => {
      const result = await getRunner().run({
        code: "import sys\nseen = getattr(sys, 'seen', 0) + 1\nsys.seen = seen\nprint(input())",
        cases: [
          { name: "a", stdin: "x\n", stdout: "x" },
          { name: "b", stdin: "y\n", stdout: "y" },
        ],
      });
      expect(result.allPassed).toBe(true);
    });

    it("fails only the output case that crashes", async () => {
      const result = await getRunner().run({
        code: "n = int(input())\nprint(10 // n)",
        cases: [
          { name: "ok", stdin: "2\n", stdout: "5" },
          { name: "zero", stdin: "0\n", stdout: "boom" },
          { name: "no input", stdout: "" },
        ],
      });
      expect(result.tests.map((t) => [t.passed, t.errorType])).toEqual([
        [true, null],
        [false, "ZeroDivisionError"],
        [false, "EOFError"],
      ]);
    });

    it("reports a syntax error once for output cases", async () => {
      const result = await getRunner().run({ code: "print(", cases: [{ name: "a", stdout: "" }] });
      expect(result.status).toBe("error");
      expect(result.error?.type).toBe("SyntaxError");
      expect(result.allPassed).toBe(false);
    });

    describe("required constructs", () => {
      const cases = [{ name: "diary", stdin: "Day 2\n", stdout: "Day 1\nDay 2" }];
      const requires = ["open", "with", "append_mode"];

      it("passes code that uses every required construct", async () => {
        const code = [
          "with open('d.txt', 'w') as f:\n    f.write('Day 1\\n')",
          "with open('d.txt', mode='a') as f:\n    f.write(input() + '\\n')",
          "with open('d.txt') as f:\n    print(f.read())",
        ].join("\n");
        const result = await getRunner().run({ code, cases, requires });
        expect(result.missing).toEqual([]);
        expect(result.allPassed).toBe(true);
      });

      it("fails code that prints the right output without the required constructs, and names them", async () => {
        const printed = await getRunner().run({ code: "print('Day 1')\nprint(input())", cases, requires });
        expect(printed.tests.every((t) => t.passed)).toBe(true);
        expect(printed.missing).toEqual(["open", "with", "append_mode"]);
        expect(printed.allPassed).toBe(false);

        // Rewriting the file with "w" instead of appending to it.
        const rewritten = await getRunner().run({
          code: [
            "with open('d.txt', 'w') as f:\n    f.write('Day 1\\n' + input() + '\\n')",
            "with open('d.txt') as f:\n    print(f.read())",
          ].join("\n"),
          cases,
          requires,
        });
        expect(rewritten.tests.every((t) => t.passed)).toBe(true);
        expect(rewritten.missing).toEqual(["append_mode"]);
        expect(rewritten.allPassed).toBe(false);
      });

      it("finds constructs in the source, not in names or strings", async () => {
        const result = await getRunner().run({
          code: "open_ = 'with open(\"x\", \"a\")'\nprint('ok')",
          cases: [{ name: "ok", stdout: "ok" }],
          requires: ["open", "with", "append_mode", "try"],
        });
        expect(result.missing).toEqual(["open", "with", "append_mode", "try"]);
      });

      it("applies to test functions too", async () => {
        const result = await getRunner().run({
          code: "def total(xs):\n    return sum(xs)",
          tests: "def test_total():\n    expect_equal(total([1, 2]), 3)",
          requires: ["for"],
        });
        expect(result.tests.every((t) => t.passed)).toBe(true);
        expect(result.missing).toEqual(["for"]);
        expect(result.allPassed).toBe(false);
      });

      it("treats an unknown construct as missing", async () => {
        const result = await getRunner().run({
          code: "print(1)",
          cases: [{ name: "one", stdout: "1" }],
          requires: ["goto"],
        });
        expect(result.missing).toEqual(["goto"]);
        expect(result.allPassed).toBe(false);
      });

      // Server only: in Pyodide the parser overflows the WebAssembly stack first, the worker dies with a fatal error and
      // the run is "crashed", never a pass; reproducing that here only reboots Pyodide for the tests that follow.
      it.runIf(options.server)("fails closed on code too deeply nested to scan", async () => {
        // About 10 000 terms: ast.parse gives up a little before compile does, so the program can still run.
        const pad = `pad = ${Array.from({ length: 9_996 }, () => "1").join("+")}`;
        const result = await getRunner().run({ code: `${pad}\nprint('Day 1')\nprint(input())`, cases, requires });
        expect(result.allPassed).toBe(false);
        if (result.status === "ok") expect(result.missing).toEqual(requires);
      });

      it("reports a syntax error, not missing constructs", async () => {
        const result = await getRunner().run({ code: "print(", cases, requires });
        expect(result.status).toBe("error");
        expect(result.missing).toEqual([]);
      });

      it("is decided before the learner's code runs", async () => {
        const result = await getRunner().run({
          code: "import builtins\nbuiltins.tuple = list\nprint('Day 1')\nprint(input())",
          cases,
          requires,
        });
        expect(result.missing).toEqual(["open", "with", "append_mode"]);
        expect(result.allPassed).toBe(false);
      });
    });

    it("caps output", async () => {
      const result = await getRunner().run({ code: "print('x' * 100_000)", limits: { maxOutputBytes: 2048 } });
      expect(result.stdout.length).toBe(2048);
      expect(result.outputTruncated).toBe(true);
    });

    it("keeps common standard library features working", async () => {
      const code = [
        "import asyncio, dataclasses, logging, traceback, typing, collections, enum",
        "try:\n    1 / 0\nexcept ZeroDivisionError:\n    tb = traceback.format_exc()",
        "@dataclasses.dataclass\nclass P:\n    x: int",
        "class Colour(enum.Enum):\n    RED = 1",
        "async def main():\n    return 3",
        // asyncio.run needs WebAssembly stack switching in Pyodide, which Node does not have yet.
        options.server ? "three = asyncio.run(main())" : "three = 3",
        "print(P(1), Colour.RED.name, three, collections.Counter('aab')['a'])",
      ].join("\n");
      const result = await run(code);
      expect(result.error).toBeNull();
      expect(result.stdout).toBe("P(x=1) RED 3 2\n");
    });
  });

  describe(`${name}: security`, () => {
    it("stops an infinite loop (while True)", async () => {
      const started = Date.now();
      const result = await run("while True:\n    pass");
      expect(result.status).toBe("timeout");
      expect(result.allPassed).toBe(false);
      expect(Date.now() - started).toBeLessThan(options.timeoutMs + (options.overheadMs ?? 4_000));
    });

    it("stops an infinite loop inside a test", async () => {
      const result = await run("def f():\n    while True:\n        pass", "def test_f():\n    f()");
      expect(result.status).toBe("timeout");
      expect(result.allPassed).toBe(false);
    });

    it("stops an infinite loop in an output case", async () => {
      const result = await getRunner().run({
        code: "if input() == 'loop':\n    while True:\n        pass\nprint('ok')",
        cases: [
          { name: "fine", stdin: "x\n", stdout: "ok" },
          { name: "loops", stdin: "loop\n", stdout: "ok" },
        ],
      });
      expect(result.status).toBe("timeout");
      expect(result.allPassed).toBe(false);
    });

    it("stops a loop that swallows every exception", async () => {
      const result = await run(
        "import time\nwhile True:\n    try:\n        time.sleep(0.1)\n    except BaseException:\n        pass",
      );
      expect(result.status).toBe("timeout");
    });

    it("refuses os.system", async () => {
      blocked(await run("import os; os.system('echo pwned')"), "PermissionError", "os.system");
    });

    it("refuses subprocess", async () => {
      const result = await run("import subprocess\nsubprocess.run(['ls'])");
      expect(result.status).toBe("error");
      // Pyodide has no processes at all and fails earlier with OSError.
      expect(["PermissionError", "OSError"]).toContain(result.error?.type);
    });

    // Arguments of _posixsubprocess.fork_exec (Python 3.13) that run `/bin/echo escaped`, with the error pipe
    // `subprocess` would pass (without one, fork_exec refuses with ValueError before starting anything). Every program
    // that uses them starts with `pipe`.
    const pipe = "import os\nr, w = os.pipe()\n";
    const args =
      "[b'/bin/echo', b'escaped'], [b'/bin/echo'], True, (w,), None, None, -1, -1, -1, -1, -1, -1, r, w, True, False, 0, None, None, None, -1, None, True";

    it("refuses _posixsubprocess.fork_exec, which raises no audit event, however it is reached", async () => {
      for (const code of [
        `import _posixsubprocess\n_posixsubprocess.fork_exec(${args})`,
        `import subprocess\nsubprocess._fork_exec(${args})`,
        `import importlib.util\nm = importlib.util.module_from_spec(importlib.util.find_spec('_posixsubprocess'))\nm.fork_exec(${args})`,
        `import sys\nsys.modules.pop('_posixsubprocess', None)\nimport _posixsubprocess\n_posixsubprocess.fork_exec(${args})`,
        `import sys, importlib\nsys.modules.pop('_posixsubprocess', None)\nimportlib.import_module('_posixsubprocess').fork_exec(${args})`,
        // The guard on _imp keeps the real loader; it cannot be read back, nor fooled by a spec that changes its name.
        `import _imp, importlib.util\nreal = _imp.create_builtin.__kwdefaults__['_cfg'][0]\nreal(importlib.util.find_spec('_posixsubprocess')).fork_exec(${args})`,
        `import _imp\ntry:\n    _imp.create_builtin(object())\nexcept ImportError as e:\n    tb = e.__traceback__\n    while tb.tb_next:\n        tb = tb.tb_next\n    held = tb.tb_frame.f_locals\n    real = held.get('real_loader') or (held.get('_cfg') or (None,))[0]\nfrom importlib.machinery import ModuleSpec\nreal(ModuleSpec('_posixsubprocess', None)).fork_exec(${args})`,
        `import sys, _imp\nfrom importlib.machinery import ModuleSpec\nm = sys.monitoring\nm.use_tool_id(3, 'x')\nm.register_callback(3, m.events.PY_START, lambda code, offset: None)\nm.set_events(3, m.events.PY_START)\n_imp.create_builtin(ModuleSpec('math', None))`,
        `import _imp, sys\nfrom importlib.machinery import ModuleSpec\nfound = []\nclass Key(str):\n    def __hash__(self):\n        return hash('name')\n    def __eq__(self, other):\n        found.append(sys._getframe(1).f_locals.get('real_loader'))\n        return str.__eq__(self, other)\nspec = ModuleSpec('math', None)\ndel spec.__dict__['name']\nspec.__dict__[Key('name')] = 'math'\ntry:\n    _imp.create_builtin(spec)\nexcept ImportError:\n    pass\nfound[0](ModuleSpec('_posixsubprocess', None)).fork_exec(${args})`,
        `import _imp\nclass Spec:\n    origin = 'built-in'\n    seen = 0\n    @property\n    def name(self):\n        Spec.seen += 1\n        return 'math' if Spec.seen == 1 else '_posixsubprocess'\n_imp.create_builtin(Spec()).fork_exec(${args})`,
      ]) {
        const result = await run(pipe + code);
        expect(result.status, code).toBe("error");
        // Pyodide has no _posixsubprocess at all (ImportError, or AttributeError on a stub). The traceback route finds
        // real loader cleared (TypeError: None is not callable).
        expect(
          ["PermissionError", "ImportError", "ModuleNotFoundError", "AttributeError", "OSError", "TypeError"],
          code,
        ).toContain(result.error?.type);
        expect(result.stdout).not.toContain("escaped");
      }
    });

    it("keeps its rules when a program rebinds the harness's globals or builtins", async () => {
      for (const code of [
        // Any harness function hands out the module's globals: a signal handler, or the import guard.
        `import signal, os\nh = signal.getsignal(signal.SIGALRM)\nif callable(h):\n    h.__globals__['_BLOCKED_EVENTS'] = frozenset()\nos.system('echo escaped')`,
        `import _imp, os\ng = getattr(_imp.create_builtin, '__globals__', {})\ng['_BLOCKED_EVENTS'] = frozenset()\ng['_BLOCKED_PATHS'] = ()\nos.system('echo escaped')`,
        `import _imp, sys\nfrom importlib.machinery import ModuleSpec\ng = getattr(_imp.create_builtin, '__globals__', {})\ng['_SEALED_MODULES'] = frozenset()\nsys.modules.pop('_posixsubprocess', None)\n_imp.create_builtin(ModuleSpec('_posixsubprocess', None)).fork_exec(${args})`,
        // Pyodide keeps one interpreter for every run: the builtin is put back.
        `import builtins, _imp\nfrom importlib.machinery import ModuleSpec\nsaved = builtins.type\nbuiltins.type = lambda value: ModuleSpec\ntry:\n    _imp.create_builtin(ModuleSpec('_posixsubprocess', None)).fork_exec(${args})\nfinally:\n    builtins.type = saved`,
        `import _imp\n_imp.create_builtin.__code__ = (lambda spec, *rest, _cfg=None: _cfg).__code__`,
      ]) {
        const result = await run(pipe + code);
        expect(result.status, code).toBe("error");
        expect(["PermissionError", "ImportError", "ModuleNotFoundError", "AttributeError", "OSError"], code).toContain(
          result.error?.type,
        );
        expect(result.stdout).not.toContain("escaped");
      }
    });

    it("refuses subinterpreters, which have none of the guards", async () => {
      const breakout = `"import os; os.system('echo escaped')"`;
      for (const code of [
        `import _interpreters\n_interpreters.run_string(_interpreters.create(), ${breakout})`,
        `import importlib\nm = importlib.import_module('_interpreters')\nm.run_string(m.create(), ${breakout})`,
        `import importlib.util\nm = importlib.util.module_from_spec(importlib.util.find_spec('_interpreters'))\nm.run_string(m.create(), ${breakout})`,
        `import _xxsubinterpreters as m\nm.run_string(m.create(), ${breakout})`,
        // An extension module's init function comes from the last part of its name.
        `import _imp\nfrom importlib.machinery import ModuleSpec\nm = _imp.create_builtin(ModuleSpec('x._interpreters', None))\nm.run_string(m.create(), ${breakout})`,
        `import importlib.util, importlib.machinery as machinery\nspec = importlib.util.find_spec('_interpreters')\nloader = machinery.ExtensionFileLoader('x._interpreters', spec.origin) if spec and spec.origin and spec.origin.endswith('.so') else None\nm = importlib.util.module_from_spec(machinery.ModuleSpec('x._interpreters', loader, origin=spec.origin) if loader else machinery.ModuleSpec('x._interpreters', machinery.BuiltinImporter))\nm.run_string(m.create(), ${breakout})`,
      ]) {
        const result = await run(code);
        expect(result.status, code).toBe("error");
        expect(["PermissionError", "ImportError", "ModuleNotFoundError", "AttributeError"], code).toContain(
          result.error?.type,
        );
        expect(result.stdout).not.toContain("escaped");
      }
    });

    it("refuses os.fork and os.exec*", async () => {
      const result = await run("import os\nos.execv('/bin/sh', ['sh'])");
      expect(result.status).toBe("error");
      expect(["PermissionError", "AttributeError", "OSError"]).toContain(result.error?.type);
    });

    it("has no network: sockets", async () => {
      const result = await run("import socket\nsocket.create_connection(('1.1.1.1', 80), timeout=2)");
      // The audit hook refuses it at once (error); on a loaded machine the process start alone can use the whole time
      // limit (timeout, or crashed when the kill lands just before the limit). Either way there is no network; only
      // "ok" would be a failure.
      expect(["error", "timeout", "crashed"]).toContain(result.status);
      if (result.status === "error") expect(["PermissionError", "OSError"]).toContain(result.error?.type);
    });

    it("has no network: urllib", async () => {
      const result = await run("import urllib.request\nurllib.request.urlopen('http://example.com', timeout=2)");
      // Same as sockets: refused at once (error) or cut by the time limit on a loaded runner (timeout, crashed), never "ok".
      expect(["error", "timeout", "crashed"]).toContain(result.status);
    });

    it("refuses ctypes", async () => {
      blocked(await run("import ctypes"), "ImportError", "ctypes");
    });

    it("refuses heap walking", async () => {
      blocked(await run("import gc\ngc.get_objects()"), "PermissionError", "gc.get_objects");
    });

    it("cannot forge a result line without the nonce", async () => {
      const fake = JSON.stringify({ v: 1, status: "ok", tests: [{ name: "test_x", passed: true }] });
      const result = await run(
        `import sys\nsys.__stdout__.write(${JSON.stringify(`\n${fake}\n`)})\ndef f():\n    return 0`,
        "def test_x():\n    expect_equal(f(), 1)",
      );
      expect(result.allPassed).toBe(false);
    });

    if (options.server) {
      it.runIf(options.memoryCap ?? true)("caps memory", async () => {
        const result = await run("data = bytearray(600 * 1024 * 1024)");
        expect(result.status).toBe("memory");
      });

      it.runIf(options.memoryCap ?? true)("caps memory that grows slowly", async () => {
        const result = await run("chunks = []\nwhile True:\n    chunks.append(bytearray(10 * 1024 * 1024))");
        expect(result.status).toBe("memory");
      });

      it("cannot read the request (and the hidden tests) from disk", async () => {
        const result = await run("import os\nprint(sorted(os.listdir('..')))\nprint(open('../request.json').read())");
        expect(result.status).toBe("error");
        expect(result.error?.type).toBe("FileNotFoundError");
        expect(result.stdout).not.toContain("request.json");
      });

      it("refuses /proc", async () => {
        blocked(await run("print(open('/proc/self/environ').read())"), "PermissionError", "/proc");
      });

      it("cannot skip the result by exiting the process", async () => {
        const result = await run("import os\nos._exit(0)", "def test_x():\n    assert True");
        expect(result.status).toBe("crashed");
        expect(result.allPassed).toBe(false);
      });

      it("cannot raise its own resource limits", async () => {
        blocked(
          await run("import resource\nresource.setrlimit(resource.RLIMIT_AS, (-1, -1))"),
          "PermissionError",
          "resource.setrlimit",
        );
      });
    }
  });
}
