"""Probe: can this deployment run Python next to the Next.js app (issue #7)?

A Vercel Function on the Python runtime. GET runs a few fixed programs in a child Python process, the way the trusted
runner of #7 will run content checks: `python -I`, an environment holding only PATH, MALLOC_ARENA_MAX (and the
loader path LD_LIBRARY_PATH where the platform sets it), a 128 MB
address-space cap and a 5 s timeout. The answer names checks, versions and timings only. It takes no input, so it can
run nothing but these programs; it goes away when the trusted runner lands.
"""

import json
import os
import subprocess
import sys
import tempfile
import time
from http.server import BaseHTTPRequestHandler

CHILD_ENV = {"PATH": "/usr/bin:/bin", "MALLOC_ARENA_MAX": "1"}
# On Vercel (Lambda) the interpreter may find libpython only through LD_LIBRARY_PATH: system paths, not a secret.
if os.environ.get("LD_LIBRARY_PATH"):
    CHILD_ENV["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH"]

PROGRAMS = {
    "hello": "print(6 * 7)",
    "threads": (
        "import threading\n"
        "out = []\n"
        "ts = [threading.Thread(target=out.append, args=(i,)) for i in range(4)]\n"
        "[t.start() for t in ts]\n"
        "[t.join() for t in ts]\n"
        "print(sorted(out))"
    ),
    "asyncio": (
        "import asyncio\n"
        "async def two():\n"
        "    await asyncio.sleep(0)\n"
        "    return 2\n"
        "print(asyncio.run(two()))"
    ),
    "memory_cap": (
        "import resource\n"
        "resource.setrlimit(resource.RLIMIT_AS, (128 * 1024 * 1024, 128 * 1024 * 1024))\n"
        "try:\n"
        "    data = bytearray(300 * 1024 * 1024)\n"
        "    print('allocated')\n"
        "except MemoryError:\n"
        "    print('MemoryError')"
    ),
    # Which names of the probe's own environment reach the child: only the two it was given.
    "environment": "import json, os\nprint(json.dumps(sorted(os.environ)))",
}

EXPECTED = {
    "hello": "42",
    "threads": "[0, 1, 2, 3]",
    "asyncio": "2",
    "memory_cap": "MemoryError",
}
# The interpreter may add LC_CTYPE itself (-X utf8 coerces the locale): fine. Nothing else may appear.
ALLOWED_ENV = set(CHILD_ENV) | {"LC_CTYPE"}


def run(name, source, workdir):
    path = os.path.join(workdir, f"{name}.py")
    with open(path, "w", encoding="utf-8") as f:
        f.write(source)
    started = time.monotonic()
    try:
        done = subprocess.run(
            [sys.executable, "-I", "-X", "utf8", path],
            cwd=workdir,
            env=CHILD_ENV,
            capture_output=True,
            text=True,
            timeout=5,
        )
        out = done.stdout.strip()
        result = {"ms": round((time.monotonic() - started) * 1000), "exit": done.returncode}
        if name == "environment":
            # A count, never the names: this check exists to catch a leak, and must not publish one.
            unexpected = len(set(json.loads(out)) - ALLOWED_ENV) if done.returncode == 0 else None
            result["ok"] = unexpected == 0
            result["unexpected"] = unexpected
            return result
        result["ok"] = done.returncode == 0 and out == EXPECTED[name]
        if not result["ok"]:
            result["stdout"] = out[-300:]
            result["stderr"] = done.stderr.strip()[-300:]
        return result
    except Exception as error:  # noqa: BLE001 - the probe reports whatever went wrong
        return {"ok": False, "ms": round((time.monotonic() - started) * 1000), "error": type(error).__name__}


def probe():
    started = time.monotonic()
    with tempfile.TemporaryDirectory() as workdir:
        checks = {name: run(name, source, workdir) for name, source in PROGRAMS.items()}
    return {
        "ok": all(check["ok"] for check in checks.values()),
        "python": sys.version.split()[0],
        "platform": sys.platform,
        "cpus": os.cpu_count(),
        "ms": round((time.monotonic() - started) * 1000),
        "checks": checks,
    }


class handler(BaseHTTPRequestHandler):  # noqa: N801 - the name the Vercel Python runtime looks for
    def do_GET(self):  # noqa: N802
        report = probe()
        body = json.dumps(report).encode("utf-8")
        self.send_response(200 if report["ok"] else 503)
        self.send_header("Content-Type", "application/json")
        # Cached at the edge for 5 minutes: repeated hits cost no function time.
        self.send_header("Cache-Control", "public, s-maxage=300")
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    print(json.dumps(probe(), indent=2))
