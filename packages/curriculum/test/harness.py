"""Runs learner-style Python programs for the curriculum tests.

Usage:
  python3 -I harness.py run <source>     runs <source> as main.py; stdin is the program's stdin
  python3 -I harness.py constructs       reads a JSON list of sources on stdin, prints the constructs of each

The run follows the PyLab run conventions (see src/define.ts): input("prompt") does not write its prompt.
"""

import ast
import builtins
import json
import sys
import traceback


def run(source: str) -> int:
    real_input = builtins.input
    builtins.input = lambda prompt="": real_input()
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


def constructs(source: str) -> list[str] | None:
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return None
    found: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.BinOp) and isinstance(node.op, ARITHMETIC):
            found.add("arithmetic")
        elif isinstance(node, ast.JoinedStr):
            found.add("f_string")
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in CALLS:
            found.add(CALLS[node.func.id])
        elif isinstance(node, ast.Compare):
            for op in node.ops:
                found.add("membership" if isinstance(op, (ast.In, ast.NotIn)) else "comparison")
        elif isinstance(node, ast.If):
            found.add("if")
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


def main() -> int:
    if sys.argv[1] == "run":
        return run(sys.argv[2])
    if sys.argv[1] == "constructs":
        sources = json.load(sys.stdin)
        print(json.dumps([constructs(source) for source in sources]))
        return 0
    raise SystemExit(f"unknown mode {sys.argv[1]}")


if __name__ == "__main__":
    sys.exit(main())
