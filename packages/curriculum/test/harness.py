"""Runs learner-style Python programs for the curriculum tests.

Usage:
  python3 -I harness.py run <source>     runs <source> as main.py; stdin is the program's stdin
  python3 -I harness.py cpu <source>     runs <source> as run does, then writes the CPU seconds it used to stderr as "cpu=<seconds>"
  python3 -I harness.py constructs       reads a JSON list of sources on stdin, prints the constructs of each
  python3 -I harness.py server_modules   reads a JSON list of sources on stdin, prints the server-only modules each imports

The run follows the PyLab run conventions (see src/define.ts): input("prompt") does not write its prompt.
"""

import ast
import builtins
import json
import os
import sys
import tempfile
import time
import traceback


def use_recordings() -> None:
    """With PYLAB_AI_RECORDINGS (a JSON list), `pylab_ai` answers from those recordings, as in the sandbox."""
    recordings = os.environ.get("PYLAB_AI_RECORDINGS")
    if recordings is None:
        return
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, os.path.join(here, "..", "..", "sandbox", "src", "harness"))
    import pylab_ai  # noqa: PLC0415 - only for programs that talk to the simulated model

    pylab_ai._use_recordings(json.loads(recordings))


def run(source: str) -> int:
    use_recordings()
    real_input = builtins.input
    builtins.input = lambda prompt="": real_input()
    # Programs may write files (band P2): do it in a throwaway directory, as the sandbox does.
    workdir = tempfile.TemporaryDirectory(prefix="pylab-run-")
    os.chdir(workdir.name)
    try:
        code = compile(source, "main.py", "exec")
        exec(code, {"__name__": "__main__"})
    except BaseException:  # noqa: BLE001 - every failure is reported as a traceback
        sys.stdout.flush()
        traceback.print_exc(limit=-1)
        return 1
    return 0


ARITHMETIC = (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod, ast.Pow)
CALLS = {"len": "len", "input": "input", "range": "range", "int": "conversion", "float": "conversion", "str": "conversion"}


KEYWORD_BUILTINS = {"print", "sorted", "open", "max", "min", "round", "sum", "enumerate", "dict", "list", "set", "zip"}
LIST_METHODS = {"insert", "pop", "remove", "sort", "reverse", "extend", "copy", "clear"}
DICT_METHODS = {"get", "items", "keys", "values", "setdefault", "update"}
STR_METHODS = {
    "upper", "lower", "strip", "lstrip", "rstrip", "replace", "find", "count", "startswith", "endswith",
    "title", "capitalize", "isdigit", "isalpha",
}


def attribute_constructs(attr: str) -> str | None:
    if attr == "append":
        return "append"
    if attr in LIST_METHODS:
        return "list_method"
    if attr in DICT_METHODS:
        return "dict_method"
    if attr in STR_METHODS:
        return "str_method"
    if attr in ("split", "join"):
        return "split_join"
    return None


def open_mode(call: ast.Call) -> str | None:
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


def constructs(source: str) -> list[str] | None:
    """Keep in sync with `_constructs` in packages/sandbox/src/harness/harness.py, which checks the learner's code."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return None
    found: set[str] = set()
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
        if isinstance(node, ast.BinOp) and isinstance(node.op, ARITHMETIC):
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
                if node.func.id in CALLS:
                    found.add(CALLS[node.func.id])
                if node.func.id == "open":
                    found.add("open")
                    mode = open_mode(node)
                    if mode is not None and "a" in mode:
                        found.add("append_mode")
                if node.keywords and node.func.id not in KEYWORD_BUILTINS and node.func.id not in CALLS:
                    found.add("keyword_arg")
            elif isinstance(node.func, ast.Attribute):
                kind = attribute_constructs(node.func.attr)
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
    return sorted(found)


# Modules Pyodide cannot run: asyncio.run needs WebAssembly stack switching and threads never start.
SERVER_MODULES = ("asyncio", "threading", "concurrent.futures", "_thread")


def server_modules(source: str) -> list[str] | None:
    """The server-only modules a program imports (import x, import x.y, from x import y, from x.y import z)."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return None
    names: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
            names.append(node.module)
            names.extend(f"{node.module}.{alias.name}" for alias in node.names)
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "__import__":
            if node.args and isinstance(node.args[0], ast.Constant) and isinstance(node.args[0].value, str):
                names.append(node.args[0].value)
    found = {m for m in SERVER_MODULES for name in names if name == m or name.startswith(m + ".")}
    return sorted(found)


def main() -> int:
    if sys.argv[1] == "run":
        return run(sys.argv[2])
    if sys.argv[1] == "cpu":
        status = run(sys.argv[2])
        # CPU time, not wall time: it does not grow when the machine is busy with other work.
        print(f"cpu={time.process_time():.3f}", file=sys.stderr)
        return status
    if sys.argv[1] == "constructs":
        sources = json.load(sys.stdin)
        print(json.dumps([constructs(source) for source in sources]))
        return 0
    if sys.argv[1] == "server_modules":
        sources = json.load(sys.stdin)
        print(json.dumps([server_modules(source) for source in sources]))
        return 0
    raise SystemExit(f"unknown mode {sys.argv[1]}")


if __name__ == "__main__":
    sys.exit(main())
