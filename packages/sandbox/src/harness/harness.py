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

Before the learner's code runs it also installs ``pylab_ai`` (pylab_ai.py, next
to this file), the simulated model client of the "Python for AI" track, with
the request's recorded responses. In the AI exam's final project (server only,
#20) it talks instead to PyLab's model endpoint, the one host the sandbox's
network policy lets through: the audit hook then lets the program resolve that
host and connect to its port, and nothing else.

Known limit: tests run in the same interpreter as the learner's code, so a
determined learner can tamper with the interpreter (for example by walking
frames). Forged results still need the per-run nonce. The audit hook's rules
cannot be changed from Python (they live in its closure, see
_make_audit_hook), but code that runs inside a harness frame, such as a
finalizer or a signal handler firing during the import guard, can reach what
that frame holds. See README.md.

Tests are plain functions named ``test_*``. They can ``from solution import
...`` or use the learner's names directly, and should prefer ``expect_equal``
to a bare ``==`` so that objects with a rigged ``__eq__`` cannot pass.
"""

import ast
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
# The model client of the "Python for AI" track, shipped next to this file (see pylab_ai.py).
AI_MODULE = "pylab_ai"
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
        "sys._current_exceptions",
        "sys.settrace",
        "sys.setprofile",
        "sys.monitoring.register_callback",
        "resource.setrlimit",
        "resource.prlimit",
        "signal.pthread_kill",
        "webbrowser.open",
    }
)
_BLOCKED_PREFIXES = ("ctypes.",)
# A subinterpreter has none of this interpreter's guards (an audit hook added in Python covers only its own
# interpreter), so the modules that make one are refused like ctypes.
_SUBINTERPRETERS = ("_interpreters", "_interpqueues", "_interpchannels", "_xxsubinterpreters", "_xxinterpchannels")
# CPython's own test modules, where installed, reach the C API directly.
_TEST_CAPI = ("_testcapi", "_testinternalcapi", "_testlimitedcapi", "_testmultiphase", "_testsinglephase")
_BLOCKED_MODULES = frozenset(
    {"ctypes", "_ctypes", "cffi", "_cffi_backend", "js", "pyodide_js", "pyodide.http", "_posixsubprocess", *_SUBINTERPRETERS, *_TEST_CAPI}
)
# Built-in modules nobody may load (a fresh copy of): the one that starts processes, the one that loads built-in
# modules, and the subinterpreters. `importlib.import_module` and `importlib.util.module_from_spec` raise no `import`
# event, so these are refused where every import of a built-in or extension module ends: `_imp`.
_SEALED_MODULES = frozenset({"_posixsubprocess", "_imp", *_SUBINTERPRETERS, *_TEST_CAPI})
_BLOCKED_PATHS = ("/proc", "/sys", "/dev/")
_ALLOWED_PATHS = frozenset({"/dev/null"})

_hook_installed = False


class SandboxTimeout(BaseException):
    """Raised by the wall-clock timer. BaseException so `except Exception` cannot swallow it."""


def _make_audit_hook(guards, network=None):
    """The audit hook, with its rules and the names it uses bound in its closure.

    ``network``, the AI final project's endpoint as ``(host, port)``: resolving that host and connecting to that port
    are let through, every other address stays refused. The sandbox's network policy, which lets only that host out,
    is the boundary; this keeps the rest of the harness's rule.

    A program can reach the harness's module globals (any harness function's ``__globals__``) and rebind builtins, so
    the hook reads neither: changing ``_BLOCKED_EVENTS`` or ``builtins.isinstance`` after this changes nothing. The hook
    itself is kept by ``sys.addaudithook`` alone, where Python cannot reach it.
    """
    blocked_events = _BLOCKED_EVENTS
    blocked_prefixes = _BLOCKED_PREFIXES
    blocked_modules = _BLOCKED_MODULES
    sealed_modules = _SEALED_MODULES
    blocked_paths = _BLOCKED_PATHS
    allowed_paths = _ALLOWED_PATHS
    guards = tuple(guards)
    guarded_access = frozenset({"object.__getattr__", "object.__setattr__", "object.__delattr__"})
    kind, str_type, bytes_type, decode = type, str, bytes, bytes.decode
    refused, unavailable = PermissionError, ImportError
    allowed_host, allowed_port = network if network else (None, None)
    tuple_type, int_type = tuple, int

    def reachable(event, args):
        """Whether a network event goes to the AI endpoint (only with ``network``)."""
        if allowed_host is None or not args:
            return False
        if event == "socket.getaddrinfo":
            host = args[0]
            if kind(host) is bytes_type:
                host = decode(host, "ascii", "replace")
            port = args[1] if len(args) > 1 else None
            if kind(port) is str_type and port.isdigit():
                port = int_type(port)
            return kind(host) is str_type and host.lower() == allowed_host and port in (allowed_port, None)
        if event == "socket.connect" and len(args) > 1:
            address = args[1]
            return kind(address) is tuple_type and len(address) >= 2 and address[1] == allowed_port
        return False

    def hook(event, args):
        if event in blocked_events or event.startswith(blocked_prefixes):
            if reachable(event, args):
                return
            raise refused(f"{event} is not allowed in the PyLab sandbox")
        # Reading an import guard's __kwdefaults__ would hand out the real `_imp` function it keeps there, and replacing
        # its __code__ would run a program's code with it. Compared by identity: nothing a program defines runs here.
        if event in guarded_access and args:
            target = args[0]
            for guard in guards:
                if target is guard:
                    raise refused("the PyLab sandbox's import guard cannot be inspected")
        if event == "import" and args and kind(args[0]) is str_type:
            name = args[0]
            if name in blocked_modules or name.rpartition(".")[2] in sealed_modules:
                raise unavailable(f"module {name!r} is not available in the PyLab sandbox")
        if event == "open" and args:
            path = args[0]
            if kind(path) is bytes_type:
                path = decode(path, "utf-8", "replace")
            if kind(path) is str_type and path not in allowed_paths and path.startswith(blocked_paths):
                raise refused(f"access to {path} is not allowed in the PyLab sandbox")

    return hook


def _refuse_process(*args, **kwargs):
    raise PermissionError("starting a process is not allowed in the PyLab sandbox")


def _seal_process_spawning():
    """Close the one way to start a process that raises no audit event.

    ``_posixsubprocess.fork_exec`` is what ``subprocess`` calls underneath ``Popen``; called directly it forks and
    executes a program without the ``subprocess.Popen`` event the hook refuses. So, before any program runs:
    ``subprocess`` is loaded (and with it ``_posixsubprocess``, so a later ``import`` finds the sealed one), and
    ``fork_exec`` and ``subprocess._fork_exec`` are replaced with a function that refuses. A fresh copy of the module
    (``import`` after removing it from ``sys.modules``, ``importlib.import_module``, ``module_from_spec``) has to be
    built by ``_imp``, whose two builders refuse the sealed modules (subinterpreters included). The ``import``
    statement for them is refused by the hook too. Pyodide has no processes: whatever is missing there is skipped.

    Defence in depth, like the rest of the harness: the isolation is the sandbox's microVM (and, for the trusted
    runner, that it runs only content PyLab publishes).
    """
    guards = []
    try:
        import subprocess  # noqa: F401 - loads _posixsubprocess before the hook, see above
        import _posixsubprocess
    except ImportError:
        _posixsubprocess = None
    if _posixsubprocess is not None:
        _posixsubprocess.fork_exec = _refuse_process
        sub = sys.modules.get("subprocess")
        if sub is not None and hasattr(sub, "_fork_exec"):
            sub._fork_exec = _refuse_process
    try:
        import _imp
        from importlib.machinery import ModuleSpec
        from types import SimpleNamespace
    except ImportError:
        return guards
    read_dict = dict.get
    raw = object.__getattribute__
    for name in ("create_builtin", "create_dynamic"):
        real = getattr(_imp, name, None)
        if real is None:
            continue

        # The real function is passed a copy of the spec's name and origin, read straight from its __dict__: no code of
        # the program (a property, a str subclass) runs between the check and the call, and the spec cannot change in
        # between. Everything the guard uses comes from `_cfg`, one tuple, not from the harness's globals or builtins,
        # which a program can rebind; a caller who passes its own `_cfg` replaces the real loader with it too. The hook
        # refuses reading or replacing the guard's attributes (__kwdefaults__, __code__), and the locals holding the
        # real loader are cleared on the way out, so a caught exception's traceback hands out nothing.
        def create(spec, *rest, _cfg=(real, ModuleSpec, raw, dict.items, SimpleNamespace, _SEALED_MODULES, type, str,
                                      ImportError)):
            real_loader, spec_type, raw_get, items_of, fresh, sealed, type_of, text, error = _cfg
            try:
                if type_of(spec) is not spec_type:
                    raise error("only a module spec can load a built-in module in the PyLab sandbox")
                # Walked, not looked up: a lookup would call a str subclass key's __eq__, which is program code.
                module = origin = None
                for key, value in items_of(raw_get(spec, "__dict__")):
                    if type_of(key) is not text:
                        raise error("only a module spec can load a built-in module in the PyLab sandbox")
                    if key == "name":
                        module = value
                    elif key == "origin":
                        origin = value
                if type_of(module) is not text or (origin is not None and type_of(origin) is not text):
                    raise error("only a module spec can load a built-in module in the PyLab sandbox")
                # An extension module's init function is named after the last part of the name: `x._interpreters`
                # loads `_interpreters`.
                if module in sealed or module.rpartition(".")[2] in sealed:
                    raise error(f"module {module!r} is not available in the PyLab sandbox")
                return real_loader(fresh(name=module, origin=origin), *rest)
            finally:
                real_loader = _cfg = None

        guards.append(create)
        setattr(_imp, name, create)
    return guards


def _install_guards(network=None):
    """Seal process creation and install the audit hook, once per interpreter: before any program runs."""
    global _hook_installed
    if _hook_installed:
        return
    sys.addaudithook(_make_audit_hook(_seal_process_spawning(), network))
    _hook_installed = True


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
    # The AI final project waits for the model: its wall time grows by that wait, its CPU time does not.
    wall_s = timeout_s + max(0, int((cfg.get("aiGateway") or {}).get("waitMs") or 0)) / 1000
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
        signal.setitimer(signal.ITIMER_REAL, wall_s)
        return lambda: signal.setitimer(signal.ITIMER_REAL, 0)
    except (ImportError, AttributeError, ValueError, OSError):
        return lambda: None


def _quiet_input(prompt=""):
    """input() that reads stdin without echoing the prompt, so prompts never change graded output."""
    line = sys.stdin.readline()
    if not line:
        raise EOFError("EOF when reading a line")
    return line[:-1] if line.endswith("\n") else line


def _ai_installer(recordings_json, gateway=None):
    """A function that installs a fresh ``pylab_ai`` module with the request's recorded responses.

    The module is loaded from the file next to the harness before the learner's code runs, once per run (and per
    output case), so nothing a program does to it, or to its recordings, carries over to the next run. With
    ``gateway`` (the AI final project, #20) it calls the real model through PyLab's endpoint instead.
    """
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), AI_MODULE + ".py")
    try:
        with open(path, encoding="utf-8") as f:
            compiled = compile(f.read(), path, "exec")
    except OSError:
        return lambda: None

    def install():
        module = type(sys)(AI_MODULE)
        module.__file__ = path
        exec(compiled, module.__dict__)
        if gateway:
            module._use_gateway(gateway["url"], gateway["token"])
        else:
            module._use_recordings(json.loads(recordings_json))
        sys.modules[AI_MODULE] = module

    return install


def _run_cases(code, stdins, limit, runs, install_ai):
    """Runs the program once per stdin, each time from a fresh namespace. Expected outputs never reach Python."""
    compiled = compile(code, STUDENT_FILE, "exec")
    for stdin in stdins:
        install_ai()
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


# Constructs a program uses, found with `ast` before the program runs: an item's `requires` lists the ones the
# learner's code must contain (a loop exercise needs a loop, a file exercise must open a file). Same vocabulary and
# rules as `constructs` in packages/curriculum/test/harness.py, which checks the reference solutions: keep them in sync
# (`pnpm items:eval` runs every reference solution here with its `requires`).
_ARITHMETIC = (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod, ast.Pow)
_CALLS = {"len": "len", "input": "input", "range": "range", "int": "conversion", "float": "conversion", "str": "conversion"}
_KEYWORD_BUILTINS = frozenset({"print", "sorted", "open", "max", "min", "round", "sum", "enumerate", "dict", "list", "set", "zip"})
_LIST_METHODS = frozenset({"insert", "pop", "remove", "sort", "reverse", "extend", "copy", "clear"})
_DICT_METHODS = frozenset({"get", "items", "keys", "values", "setdefault", "update"})
_STR_METHODS = frozenset(
    {
        "upper", "lower", "strip", "lstrip", "rstrip", "replace", "find", "count", "startswith", "endswith",
        "title", "capitalize", "isdigit", "isalpha",
    }
)


def _attribute_construct(attr):
    if attr == "append":
        return "append"
    if attr in _LIST_METHODS:
        return "list_method"
    if attr in _DICT_METHODS:
        return "dict_method"
    if attr in _STR_METHODS:
        return "str_method"
    if attr in ("split", "join"):
        return "split_join"
    return None


def _open_mode(call):
    """The mode of an open() call when it is written as a literal, else None."""
    mode = call.args[1] if len(call.args) > 1 else next((k.value for k in call.keywords if k.arg == "mode"), None)
    return mode.value if isinstance(mode, ast.Constant) and isinstance(mode.value, str) else None


_LIBRARIES = ("threading", "queue", "concurrent", "asyncio")
# What `from threading import *` (and the others) brings in that a P5 construct names.
_STAR_NAMES = ("Thread", "Lock", "RLock", "Semaphore", "BoundedSemaphore", "ThreadPoolExecutor", "Queue", "LifoQueue", "PriorityQueue", "SimpleQueue")


def _library_callee(func, imported, modules):
    """The name of a threading, queue, concurrent.futures or asyncio class a call names, else None: a class of the
    program's own called Queue or Lock is not the library's."""
    if isinstance(func, ast.Name):
        return imported.get(func.id)
    if isinstance(func, ast.Attribute):
        root = func.value
        while isinstance(root, ast.Attribute):
            root = root.value
        return func.attr if isinstance(root, ast.Name) and root.id in modules else None
    return None


def _library_names(tree):
    """What the program imports from those libraries: `from queue import Queue` as {"Queue": "Queue"}, and the local
    names that stand for a library (`import queue`, `from concurrent import futures`)."""
    imported, modules = {}, set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name.split(".")[0] in _LIBRARIES:
                    modules.add((alias.asname or alias.name).split(".")[0])
        elif isinstance(node, ast.ImportFrom) and node.module and node.module.split(".")[0] in _LIBRARIES:
            for alias in node.names:
                if alias.name == "*":
                    imported.update({name: name for name in _STAR_NAMES})
                    continue
                imported[alias.asname or alias.name] = alias.name
                modules.add(alias.asname or alias.name)
    return imported, modules


def _constructs(source):
    """The constructs `source` uses; None when it does not parse, an empty set when it is too deep to scan."""
    try:
        tree = ast.parse(source, STUDENT_FILE)
    except (SyntaxError, ValueError):
        return None
    except (RecursionError, MemoryError):
        # Nesting that ast gives up on can still compile and run: fail closed, every required construct is missing.
        return set()
    found = set()
    imported, modules = _library_names(tree)
    for node in ast.walk(tree):
        # Band P5
        if isinstance(node, ast.Call):
            callee = _library_callee(node.func, imported, modules)
            if callee == "Thread":
                found.add("thread")
            elif callee in ("Lock", "RLock"):
                found.add("lock")
            elif callee in ("Semaphore", "BoundedSemaphore"):
                found.add("semaphore")
            elif callee == "ThreadPoolExecutor":
                found.add("executor")
            elif callee in ("Queue", "LifoQueue", "PriorityQueue", "SimpleQueue"):
                found.add("queue")
            elif isinstance(node.func, ast.Name) and node.func.id == "type" and len(node.args) == 3:
                found.add("dynamic_class")
        if isinstance(node, ast.Assign) and any(
            (isinstance(target, ast.Name) and target.id == "__all__")
            or (isinstance(target, ast.Attribute) and target.attr == "__all__")
            for target in node.targets
        ):
            found.add("all_list")
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == "__all__":
            found.add("all_list")
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            for decorator in node.decorator_list:
                target = decorator.func if isinstance(decorator, ast.Call) else decorator
                name = target.id if isinstance(target, ast.Name) else target.attr if isinstance(target, ast.Attribute) else None
                if isinstance(node, ast.ClassDef):
                    if name != "dataclass":
                        found.add("class_decorator")
                elif name in ("lru_cache", "cache"):
                    found.add("cache_decorator")
                elif name == "property" or (isinstance(target, ast.Attribute) and name in ("setter", "getter", "deleter")):
                    found.add("property")
        if isinstance(node, ast.ClassDef):
            if any(keyword.arg == "metaclass" for keyword in node.keywords):
                found.add("metaclass")
            # A subclass of Thread starts threads as well.
            if any(_library_callee(base, imported, modules) == "Thread" for base in node.bases):
                found.add("thread")
            for member in node.body:
                if isinstance(member, ast.FunctionDef):
                    if member.name in ("__get__", "__set__", "__delete__", "__set_name__"):
                        found.add("descriptor")
                    elif member.name in ("__getattr__", "__setattr__", "__getattribute__", "__delattr__"):
                        found.add("attr_hook")
                    elif member.name == "__init_subclass__":
                        found.add("init_subclass")
        # Band P4
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and node.decorator_list:
            found.add("decorator")
        if isinstance(node, (ast.AnnAssign, ast.arg, ast.FunctionDef, ast.AsyncFunctionDef)):
            if (
                isinstance(node, ast.AnnAssign)
                or (isinstance(node, ast.arg) and node.annotation is not None)
                or (not isinstance(node, ast.arg) and node.returns is not None)
            ):
                found.add("annotation")
        if (
            (isinstance(node, ast.Call) and any(isinstance(arg, ast.Starred) for arg in node.args))
            or (isinstance(node, ast.arguments) and (node.vararg is not None or node.kwarg is not None))
            or (isinstance(node, ast.keyword) and node.arg is None)
        ):
            found.add("star_args")
        if isinstance(node, ast.Yield):
            found.add("yield")
        elif isinstance(node, ast.YieldFrom):
            found.add("yield_from")
        elif isinstance(node, ast.GeneratorExp):
            found.add("genexp")
        elif isinstance(node, (ast.AsyncFunctionDef, ast.AsyncFor, ast.AsyncWith)):
            found.add("async")
        elif isinstance(node, ast.Await):
            found.add("await")
        if isinstance(node, ast.BinOp) and isinstance(node.op, _ARITHMETIC):
            found.add("arithmetic")
        elif isinstance(node, ast.JoinedStr):
            found.add("f_string")
            if any(isinstance(v, ast.FormattedValue) and v.format_spec is not None for v in node.values):
                found.add("format_spec")
        elif isinstance(node, ast.FunctionDef):
            found.add("def")
            if node.args.defaults or node.args.kw_defaults:
                found.add("default_arg")
        elif isinstance(node, ast.Return):
            found.add("return")
        elif isinstance(node, ast.List):
            found.add("list")
        elif isinstance(node, ast.Dict):
            found.add("dict")
        elif isinstance(node, ast.Subscript):
            found.add("slice" if isinstance(node.slice, ast.Slice) else "index")
        elif isinstance(node, ast.With):
            found.add("with")
        elif isinstance(node, ast.Try):
            found.add("try")
            if node.orelse:
                found.add("try_else")
            if node.finalbody:
                found.add("finally")
            for handler in node.handlers:
                if handler.name is not None:
                    found.add("except_as")
                if isinstance(handler.type, ast.Tuple):
                    found.add("except_tuple")
        elif isinstance(node, ast.Raise):
            found.add("raise")
        elif isinstance(node, ast.Assert):
            found.add("assert")
        elif isinstance(node, (ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp)):
            if isinstance(node, ast.ListComp):
                found.add("list_comp")
            elif isinstance(node, ast.SetComp):
                found.add("set_comp")
            elif isinstance(node, ast.DictComp):
                found.add("dict_comp")
            if any(generator.ifs for generator in node.generators):
                found.add("comp_filter")
        elif isinstance(node, ast.Lambda):
            found.add("lambda")
        elif isinstance(node, ast.Import):
            found.add("import")
        elif isinstance(node, ast.ImportFrom):
            found.add("from_import")
        elif isinstance(node, ast.ClassDef):
            found.add("class")
            if node.bases:
                found.add("inherit")
            for member in node.body:
                if isinstance(member, ast.FunctionDef):
                    if member.name == "__init__":
                        found.add("init")
                    elif member.name.startswith("__") and member.name.endswith("__"):
                        found.add("dunder")
                    else:
                        found.add("method")
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name):
                name = node.func.id
                if name in _CALLS:
                    found.add(_CALLS[name])
                if name == "open":
                    found.add("open")
                    mode = _open_mode(node)
                    if mode is not None and "a" in mode:
                        found.add("append_mode")
                if node.keywords and name not in _KEYWORD_BUILTINS and name not in _CALLS:
                    found.add("keyword_arg")
            elif isinstance(node.func, ast.Attribute):
                kind = _attribute_construct(node.func.attr)
                if kind is not None:
                    found.add(kind)
        elif isinstance(node, ast.Compare):
            for op in node.ops:
                found.add("membership" if isinstance(op, (ast.In, ast.NotIn)) else "comparison")
        elif isinstance(node, ast.If):
            found.add("if")
            test = node.test
            if (
                isinstance(test, ast.Compare)
                and isinstance(test.left, ast.Name)
                and test.left.id == "__name__"
                and len(test.comparators) == 1
                and isinstance(test.comparators[0], ast.Constant)
                and test.comparators[0].value == "__main__"
            ):
                found.add("main_guard")
            if len(node.orelse) == 1 and isinstance(node.orelse[0], ast.If):
                found.add("elif")
        elif isinstance(node, ast.BoolOp) or (isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not)):
            found.add("bool_op")
        elif isinstance(node, ast.For):
            found.add("for")
        elif isinstance(node, ast.While):
            found.add("while")
        elif isinstance(node, ast.AugAssign):
            found.add("augmented_assignment")
        elif isinstance(node, ast.Break):
            found.add("break")
        elif isinstance(node, ast.Continue):
            found.add("continue")
    return found


def _missing_constructs(code, requires):
    """The required constructs the code does not use, in the order given. Empty when the code does not parse: the
    syntax error is reported on its own. Names the detector does not know are always missing (fail closed)."""
    if not requires:
        return ()
    found = _constructs(code)
    if found is None:
        return ()
    return tuple(name for name in dict.fromkeys(requires) if name not in found)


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


def _gateway_of(raw):
    """The AI final project's endpoint (#20) from the request: url, token and ``(host, port)``; None without one."""
    if not isinstance(raw, dict) or not isinstance(raw.get("url"), str) or not isinstance(raw.get("token"), str):
        return None
    from urllib.parse import urlsplit

    parts = urlsplit(raw["url"])
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return None
    port = parts.port or (443 if parts.scheme == "https" else 80)
    return {"url": raw["url"], "token": raw["token"], "network": (parts.hostname.lower(), port)}


def run_request(config_json):
    """Run one request and return the result line (nonce followed by JSON)."""
    global _hook_installed
    cfg = json.loads(config_json)
    nonce = cfg["nonce"]
    code = cfg["code"]
    tests = cfg.get("tests")
    cases = cfg.get("cases")
    requires = [name for name in cfg.get("requires") or () if isinstance(name, str)]
    limit = int(cfg.get("maxOutputBytes", 64 * 1024))
    enforce = bool(cfg.get("enforceLimits", True))
    encode = _encode
    gateway = _gateway_of(cfg.get("aiGateway"))
    install_ai = _ai_installer(json.dumps(cfg.get("ai") or []), gateway)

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
    missing = ()
    real_input = builtins.input
    builtins.input = _quiet_input
    cancel_timer = _set_limits(cfg) if enforce else (lambda: None)
    _install_guards(gateway["network"] if gateway else None)

    namespace = {"__name__": "solution" if tests else "__main__", "__file__": STUDENT_FILE, "__builtins__": __builtins__}
    try:
        # Checked on the source text, before the learner's code runs.
        missing = _missing_constructs(code, requires)
        if cases is not None:
            # A syntax error is reported once, as the program's error. Runs finished before a timeout are kept.
            case_runs = []
            _run_cases(code, cases, limit, case_runs, install_ai)
        else:
            install_ai()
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
        sys.modules.pop(AI_MODULE, None)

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
        "missing": list(missing),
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
