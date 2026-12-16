"""The trusted Python runner of the deployment (#7).

A Vercel Function on the Python runtime: the Node.js functions of the app have no Python, so the content checks
(`checkContent` in @pylab/services, through `pythonFunctionClient` in @pylab/sandbox/server) send their runs here. It
runs code PyLab writes itself (reference solutions, starters, lesson examples), never a learner's: that goes to the
Vercel Sandbox.

POST a JSON body signed with the deployment's CRON_SECRET (see `_verify`):

    {"files": [{"path": "harness.py", "content": "..."}, ...],
     "args": ["-I", "-X", "utf8", "{workdir}/harness.py", "{workdir}/request.json"],
     "env": {"MALLOC_ARENA_MAX": "1"}, "timeoutMs": 7000}

The files go to a fresh temporary folder, `{workdir}` in the arguments becomes that folder, and the interpreter runs
with an empty environment: only PATH, the loader path and the variables allowed below, never DATABASE_URL or a key of
the deployment. The answer is {"exitCode", "stdout", "stderr"}; a run past its time is killed (exit code 137).
"""

import hashlib
import hmac
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from http.server import BaseHTTPRequestHandler

WORKDIR = "{workdir}"
MAX_BODY = 4 * 1024 * 1024
MAX_OUTPUT = 1024 * 1024
MAX_TIMEOUT_MS = 35_000
# A signature is good for this long, so a captured request cannot be replayed later.
MAX_SKEW_S = 120
FILE_NAME = re.compile(r"^[a-z_]{1,40}\.(py|json)$")
FLAGS = frozenset({"-I", "-X", "utf8"})
ALLOWED_ENV = frozenset({"MALLOC_ARENA_MAX"})
SIGNING_CONTEXT = b"pylab trusted python v1"


def signing_key(secret):
    """The key requests are signed with: derived from CRON_SECRET, so a leaked signature never reveals the secret."""
    return hmac.new(secret.encode("utf-8"), SIGNING_CONTEXT, hashlib.sha256).digest()


def _verify(header, body, secret, now):
    """`X-PyLab-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>." + body>`, recent and correct."""
    if not secret or not header:
        return False
    parts = dict(part.split("=", 1) for part in header.split(",") if "=" in part)
    stamp, given = parts.get("t", ""), parts.get("v1", "")
    if not stamp.isdigit() or abs(now - int(stamp)) > MAX_SKEW_S:
        return False
    expected = hmac.new(signing_key(secret), stamp.encode("ascii") + b"." + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, given)


class BadRequest(Exception):
    pass


def parse(body):
    try:
        request = json.loads(body)
    except ValueError as error:
        raise BadRequest("not JSON") from error
    if not isinstance(request, dict):
        raise BadRequest("not an object")
    files = request.get("files")
    if not isinstance(files, list) or not files:
        raise BadRequest("files")
    names = set()
    for entry in files:
        if not isinstance(entry, dict) or not isinstance(entry.get("content"), str):
            raise BadRequest("files")
        if not isinstance(entry.get("path"), str) or not FILE_NAME.match(entry["path"]):
            raise BadRequest("file name")
        names.add(entry["path"])
    args = request.get("args")
    if not isinstance(args, list) or not args:
        raise BadRequest("args")
    for arg in args:
        # Interpreter flags, or a file written by this request: nothing else reaches the command line.
        if arg in FLAGS:
            continue
        if not isinstance(arg, str) or not arg.startswith(WORKDIR + "/") or arg[len(WORKDIR) + 1 :] not in names:
            raise BadRequest("argument")
    env = request.get("env") or {}
    if not isinstance(env, dict) or any(k not in ALLOWED_ENV or not isinstance(v, str) for k, v in env.items()):
        raise BadRequest("env")
    timeout_ms = request.get("timeoutMs")
    if not isinstance(timeout_ms, int) or not 100 <= timeout_ms <= MAX_TIMEOUT_MS:
        raise BadRequest("timeoutMs")
    return files, args, env, timeout_ms


def child_env(extra):
    env = {"PATH": "/usr/bin:/bin", **extra}
    # On Vercel (Lambda) the interpreter may find libpython only through LD_LIBRARY_PATH: system paths, not a secret.
    if os.environ.get("LD_LIBRARY_PATH"):
        env["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH"]
    return env


def run(files, args, env, timeout_ms):
    workdir = tempfile.mkdtemp(prefix="pylab-trusted-")
    try:
        for entry in files:
            with open(os.path.join(workdir, entry["path"]), "w", encoding="utf-8") as f:
                f.write(entry["content"])
        argv = [sys.executable, *(arg.replace(WORKDIR, workdir, 1) if arg not in FLAGS else arg for arg in args)]
        try:
            done = subprocess.run(
                argv,
                cwd=workdir,
                env=child_env(env),
                stdin=subprocess.DEVNULL,
                capture_output=True,
                timeout=timeout_ms / 1000,
            )
            code, out, err = done.returncode, done.stdout, done.stderr
        except subprocess.TimeoutExpired as expired:
            code, out, err = 137, expired.stdout or b"", expired.stderr or b""
        # A negative code is a signal: report it as the shell would (SIGXCPU 152, SIGKILL 137), as the local client does.
        if code < 0:
            code = 128 - code
        decode = lambda data: data[-MAX_OUTPUT:].decode("utf-8", "replace")  # noqa: E731
        return {"exitCode": code, "stdout": decode(out), "stderr": decode(err)}
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


class handler(BaseHTTPRequestHandler):  # noqa: N801 - the name the Vercel Python runtime looks for
    def _answer(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):  # noqa: N802
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return self._answer(413, {"error": "body size"})
        body = self.rfile.read(length)
        if not _verify(self.headers.get("X-PyLab-Signature"), body, os.environ.get("CRON_SECRET"), time.time()):
            return self._answer(401, {"error": "unauthorized"})
        try:
            request = parse(body)
        except BadRequest as error:
            return self._answer(400, {"error": f"bad request: {error}"})
        return self._answer(200, run(*request))

    def do_GET(self):  # noqa: N802
        return self._answer(405, {"error": "POST only"})

    def log_message(self, format, *args):  # noqa: A002 - quiet: the default logs every request line
        pass
