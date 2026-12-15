"""PyLab sandbox harness.

Runs a learner's Python code and, optionally, a test module against it, and
reports one result line: ``<nonce><json>``. The same file runs in Pyodide
(browser practice) and in the server sandbox (placement tests and exams), so
both places grade code the same way.

The harness is defence in depth, not the isolation boundary. On the server the
boundary is the Vercel Sandbox microVM with a deny-all network policy; in the
browser it is the Web Worker. On top of that the harness:

* caps CPU time, wall time and address space where the platform allows it;
* installs an audit hook that refuses process creation, network access,
  ctypes, heap walking and access to /proc, /sys and /dev;
* captures stdout/stderr with a size cap;
* reads the request (including hidden tests) and deletes the file before the
  learner's code runs, so the code cannot read the tests from disk.

Known limit: tests run in the same interpreter as the learner's code, so a
determined learner can tamper with the interpreter (for example by walking
frames). Forged results still need the per-run nonce. See README.md.

Tests are plain functions named ``test_*``. They can ``from solution import
...`` or use the learner's names directly, and should prefer ``expect_equal``
to a bare ``==`` so that objects with a rigged ``__eq__`` cannot pass.
"""

import builtins
import io
import json
import linecache
import math
import os
import sys
import traceback

STUDENT_FILE = "main.py"
TESTS_FILE = "<tests>"
PROTOCOL_VERSION = 1
MAX_MESSAGE = 2000
MAX_REPR = 200
# 4 MB: with less, C-level recursion in a thread (repr of a deeply nested list) crashes instead of raising
# RecursionError. About 25 threads still fit in 128 MB.
THREAD_STACK_BYTES = 4 * 1024 * 1024

_BLOCKED_EVENTS = frozenset(
    {
        "os.system",
        "os.exec",
        "os.posix_spawn",
        "os.spawn",
        "os.fork",
        "os.forkpty",
        "os.kill",
        "os.killpg",
        "os.putenv",
        "os.unsetenv",
        "subprocess.Popen",
        "pty.spawn",
        "socket.connect",
        "socket.bind",
        "socket.getaddrinfo",
        "socket.gethostbyname",
        "socket.gethostbyaddr",
        "socket.getnameinfo",
        "socket.sendto",
        "socket.sendmsg",
        "gc.get_objects",
        "gc.get_referrers",
        "gc.get_referents",
        "sys._current_frames",
        "sys.settrace",
        "sys.setprofile",
        "resource.setrlimit",
        "resource.prlimit",
        "signal.pthread_kill",
        "webbrowser.open",
    }
)
_BLOCKED_PREFIXES = ("ctypes.",)
_BLOCKED_MODULES = frozenset({"ctypes", "_ctypes", "cffi", "_cffi_backend", "js", "pyodide_js", "pyodide.http"})
_BLOCKED_PATHS = ("/proc", "/sys", "/dev/")
_ALLOWED_PATHS = frozenset({"/dev/null"})

_hook_installed = False


class SandboxTimeout(BaseException):
    """Raised by the wall-clock timer. BaseException so `except Exception` cannot swallow it."""


def _audit_hook(event, args):
    if event in _BLOCKED_EVENTS or event.startswith(_BLOCKED_PREFIXES):
        raise PermissionError(f"{event} is not allowed in the PyLab sandbox")
    if event == "import" and args and args[0] in _BLOCKED_MODULES:
        raise ImportError(f"module {args[0]!r} is not available in the PyLab sandbox")
    if event == "open" and args:
        path = args[0]
        if isinstance(path, bytes):
            path = path.decode("utf-8", "replace")
        if isinstance(path, str) and path not in _ALLOWED_PATHS and path.startswith(_BLOCKED_PATHS):
            raise PermissionError(f"access to {path} is not allowed in the PyLab sandbox")


class _CappedStream(io.TextIOBase):
    def __init__(self, limit):
        self._parts = []
        self._size = 0
        self._limit = limit
        self.truncated = False

    def writable(self):
        return True

    def write(self, s):
        if not isinstance(s, str):
            raise TypeError(f"write() argument must be str, not {type(s).__name__}")
        room = self._limit - self._size
        if room <= 0:
            if s:
                self.truncated = True
            return len(s)
        if len(s) > room:
            self.truncated = True
            self._parts.append(s[:room])
            self._size = self._limit
        else:
            self._parts.append(s)
            self._size += len(s)
        return len(s)

    def getvalue(self):
        return "".join(self._parts)


def _short_repr(value):
    try:
        text = repr(value)
    except Exception:  # noqa: BLE001 - learner objects can raise anything
        text = f"<{type(value).__name__} object>"
    return text if len(text) <= MAX_REPR else text[: MAX_REPR - 3] + "..."


_STRICT_TYPES = (bool, int, float, complex, str, bytes, list, tuple, dict, set, frozenset, type(None))


def _strict_equal(actual, expected):
    if type(expected) in _STRICT_TYPES and type(actual) is not type(expected):
        return False
    if isinstance(expected, (list, tuple)):
        return len(actual) == len(expected) and all(_strict_equal(a, e) for a, e in zip(actual, expected))
    if isinstance(expected, dict):
        if set(actual.keys()) != set(expected.keys()):
            return False
        return all(_strict_equal(actual[k], expected[k]) for k in expected)
    if isinstance(expected, float) and math.isnan(expected):
        return isinstance(actual, float) and math.isnan(actual)
    return bool(expected == actual)


def expect_equal(actual, expected, message=None):
    """Assert that `actual` equals `expected`, with the same builtin types all the way down."""
    if not _strict_equal(actual, expected):
        detail = f"expected {_short_repr(expected)}, got {_short_repr(actual)}"
        if type(expected) in _STRICT_TYPES and type(actual) is not type(expected):
            detail += f" ({type(actual).__name__} instead of {type(expected).__name__})"
        raise AssertionError(f"{message}: {detail}" if message else detail)


def expect_close(actual, expected, rel_tol=1e-9, abs_tol=1e-9, message=None):
    """Assert that a number is close to `expected`."""
    if type(actual) not in (int, float) or not math.isclose(actual, expected, rel_tol=rel_tol, abs_tol=abs_tol):
        detail = f"expected about {_short_repr(expected)}, got {_short_repr(actual)}"
        raise AssertionError(f"{message}: {detail}" if message else detail)


def expect_raises(exc_type, fn, *args, **kwargs):
    """Assert that calling `fn(*args, **kwargs)` raises `exc_type`."""
    try:
        fn(*args, **kwargs)
    except exc_type:
        return
    except Exception as exc:  # noqa: BLE001
        raise AssertionError(f"expected {exc_type.__name__}, got {type(exc).__name__}") from None
    raise AssertionError(f"expected {exc_type.__name__} to be raised")


def _safe_str(exc):
    try:
        text = str(exc)
    except Exception:  # noqa: BLE001
        text = "<unprintable message>"
    if not isinstance(text, str):
        text = "<unprintable message>"
    return text if len(text) <= MAX_MESSAGE else text[: MAX_MESSAGE - 3] + "..."


def _describe_error(exc):
    """Describe an exception using only frames from the learner's file."""
    name = type(exc).__name__
    message = _safe_str(exc)
    line = None
    lines = []
    if isinstance(exc, SyntaxError) and exc.filename == STUDENT_FILE:
        line = exc.lineno
        lines = traceback.format_exception_only(type(exc), exc)
    else:
        frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == STUDENT_FILE]
        if frames:
            line = frames[-1].lineno
            lines = ["Traceback (most recent call last):\n", *traceback.format_list(frames)]
        lines.append(f"{name}: {message}\n" if message else f"{name}\n")
    return {"type": name, "message": message, "line": line, "traceback": "".join(lines)}


def _set_limits(cfg):
    """Cap CPU time, wall time and memory where the platform supports it."""
    timeout_s = cfg["timeoutMs"] / 1000
    try:
        import resource

        memory = cfg["memoryMb"] * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_AS, (memory, memory))
        cpu = int(math.ceil(timeout_s)) + 1
        resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        resource.setrlimit(resource.RLIMIT_FSIZE, (16 * 1024 * 1024, 16 * 1024 * 1024))
    except (ImportError, ValueError, OSError):
        pass
    try:
        import _thread

        # Each thread reserves its stack in the address space (8 MB by default), which counts against the memory cap.
        _thread.stack_size(THREAD_STACK_BYTES)
    except (ImportError, AttributeError, ValueError, RuntimeError):
        pass
    try:
        import signal

        def _on_alarm(signum, frame):
            raise SandboxTimeout()

        signal.signal(signal.SIGALRM, _on_alarm)
        signal.setitimer(signal.ITIMER_REAL, timeout_s)
        return lambda: signal.setitimer(signal.ITIMER_REAL, 0)
    except (ImportError, AttributeError, ValueError, OSError):
        return lambda: None


def _quiet_input(prompt=""):
    """input() that reads stdin without echoing the prompt, so prompts never change graded output."""
    line = sys.stdin.readline()
    if not line:
        raise EOFError("EOF when reading a line")
    return line[:-1] if line.endswith("\n") else line


def _run_cases(code, stdins, limit, runs):
    """Runs the program once per stdin, each time from a fresh namespace. Expected outputs never reach Python."""
    compiled = compile(code, STUDENT_FILE, "exec")
    for stdin in stdins:
        out = _CappedStream(limit)
        err = _CappedStream(limit)
        sys.stdout, sys.stderr = out, err
        sys.stdin = io.StringIO(stdin or "")
        entry = {"stdout": "", "stderr": "", "error": None}
        runs.append(entry)
        try:
            try:
                exec(compiled, {"__name__": "__main__", "__file__": STUDENT_FILE, "__builtins__": __builtins__})
            except SystemExit:
                pass
            except (SandboxTimeout, MemoryError):
                raise
            except BaseException as exc:  # noqa: BLE001 - a crash fails this case only
                entry["error"] = _describe_error(exc)
            # Threads the program started still write to this case's output, as they would before Python exits.
            _wait_for_threads()
        finally:
            entry["stdout"] = out.getvalue()
            entry["stderr"] = err.getvalue()


def _wait_for_threads():
    """Wait for the program's threads, as Python does when a program ends.

    Idle ``ThreadPoolExecutor`` workers are told to stop first (Python's own exit hook for them), so a pool that was
    never shut down does not hang the run. A thread that never ends is stopped by the run's time limit: ``join`` gives
    way to the timer's ``SandboxTimeout``. Daemon threads are not waited for, as in Python: one still running writes
    into the next case's output, so items should not rely on daemon threads.
    """
    threading = sys.modules.get("threading")
    if threading is None:
        return
    pool = sys.modules.get("concurrent.futures.thread")
    exit_pool = getattr(pool, "_python_exit", None)
    if callable(exit_pool):
        exit_pool()
        # The next case runs in this same process and may start a new pool.
        if hasattr(pool, "_shutdown"):
            pool._shutdown = False
    main = threading.main_thread()
    # Threads can start threads: keep joining until none is left, as Python does at exit.
    while True:
        alive = [t for t in threading.enumerate() if t is not main and not t.daemon and t.is_alive()]
        if not alive:
            return
        for thread in alive:
            thread.join()


def _module_from(namespace):
    module = type(sys)("solution")
    module.__dict__.update(namespace)
    return module


def _encode(value):
    """JSON-encode the result. Kept here so learner code cannot patch it through the json module."""
    return json.JSONEncoder(ensure_ascii=False, allow_nan=False).encode(value)


def run_request(config_json):
    """Run one request and return the result line (nonce followed by JSON)."""
    global _hook_installed
    cfg = json.loads(config_json)
    nonce = cfg["nonce"]
    code = cfg["code"]
    tests = cfg.get("tests")
    cases = cfg.get("cases")
    limit = int(cfg.get("maxOutputBytes", 64 * 1024))
    enforce = bool(cfg.get("enforceLimits", True))
    encode = _encode

    linecache.cache[STUDENT_FILE] = (len(code), None, code.splitlines(True), STUDENT_FILE)
    stdout = _CappedStream(limit)
    stderr = _CappedStream(limit)
    test_output = _CappedStream(limit)
    real = (sys.stdout, sys.stderr, sys.stdin)
    sys.stdout, sys.stderr = stdout, stderr
    sys.stdin = io.StringIO(cfg.get("stdin") or "")

    status = "ok"
    error = None
    results = []
    tests_ran = False
    case_runs = None
    real_input = builtins.input
    builtins.input = _quiet_input
    cancel_timer = _set_limits(cfg) if enforce else (lambda: None)
    if not _hook_installed:
        sys.addaudithook(_audit_hook)
        _hook_installed = True

    namespace = {"__name__": "solution" if tests else "__main__", "__file__": STUDENT_FILE, "__builtins__": __builtins__}
    try:
        if cases is not None:
            # A syntax error is reported once, as the program's error. Runs finished before a timeout are kept.
            case_runs = []
            _run_cases(code, cases, limit, case_runs)
        else:
            try:
                exec(compile(code, STUDENT_FILE, "exec"), namespace)
            except SystemExit:
                pass
            except (SandboxTimeout, MemoryError):
                raise
            except BaseException:
                # Threads still print after the main program fails, as in Python.
                _wait_for_threads()
                raise
            _wait_for_threads()
        if tests and cases is None:
            # Output printed while tests run can echo test inputs, so it is kept apart.
            sys.stdout = sys.stderr = test_output
            sys.modules["solution"] = _module_from(namespace)
            tests_ns = {
                "__name__": "tests",
                "expect_equal": expect_equal,
                "expect_close": expect_close,
                "expect_raises": expect_raises,
            }
            tests_ns.update({k: v for k, v in namespace.items() if not k.startswith("__")})
            exec(compile(tests, TESTS_FILE, "exec"), tests_ns)
            tests_ran = True
            for name, fn in list(tests_ns.items()):
                if not name.startswith("test_") or not callable(fn):
                    continue
                entry = {"name": name, "passed": False, "message": None, "errorType": None}
                results.append(entry)
                try:
                    fn()
                    entry["passed"] = True
                except AssertionError as exc:
                    entry["errorType"] = "AssertionError"
                    entry["message"] = _safe_str(exc) or "assertion failed"
                except (SandboxTimeout, MemoryError):
                    raise
                except BaseException as exc:  # noqa: BLE001 - any learner error fails the test
                    entry["errorType"] = type(exc).__name__
                    entry["message"] = f"{type(exc).__name__}: {_safe_str(exc)}"
    except SandboxTimeout:
        status = "timeout"
    except MemoryError:
        status = "memory"
    except BaseException as exc:  # noqa: BLE001
        status = "error"
        error = _describe_error(exc)
    finally:
        cancel_timer()
        builtins.input = real_input
        sys.stdout, sys.stderr, sys.stdin = real
        sys.modules.pop("solution", None)

    payload = {
        "v": PROTOCOL_VERSION,
        "status": status,
        "stdout": stdout.getvalue(),
        "stderr": stderr.getvalue(),
        "testOutput": test_output.getvalue(),
        "outputTruncated": stdout.truncated or stderr.truncated or test_output.truncated,
        "error": error,
        "testsRan": tests_ran,
        "tests": results,
        "cases": case_runs,
    }
    return nonce + encode(payload)


def _main(path):
    with open(path, encoding="utf-8") as f:
        config_json = f.read()
    os.unlink(path)
    workdir = os.path.join(os.path.dirname(os.path.abspath(path)), "work")
    os.makedirs(workdir, exist_ok=True)
    os.chdir(workdir)
    line = run_request(config_json)
    os.write(1, ("\n" + line + "\n").encode("utf-8"))
    # Skip atexit handlers and finalizers the learner may have registered.
    os._exit(0)


if __name__ == "__main__":
    _main(sys.argv[1])
