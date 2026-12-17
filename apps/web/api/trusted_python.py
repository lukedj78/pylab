"""The trusted Python runner of the deployment (#7).

A Vercel Function on the Python runtime: the Node.js functions of the app have no Python, so the content checks
(`checkContent` in @pylab/services, through `pythonFunctionClient` in @pylab/sandbox/server) send their runs here. It
runs code PyLab writes itself (reference solutions, starters, lesson examples), never a learner's: that goes to the
Vercel Sandbox.

POST a JSON body signed by the same deployment (see `_verify`):

    {"files": [{"path": "harness.py", "content": "..."}, ...],
     "args": ["-I", "-X", "utf8", "{workdir}/harness.py", "{workdir}/request.json"],
     "env": {"MALLOC_ARENA_MAX": "1"}, "timeoutMs": 7000}

The files go to a fresh temporary folder, `{workdir}` in the arguments becomes that folder, and one of the trusted
runner's scripts (harness.py, scan.py, example.py) runs with an environment holding only PATH, the loader path and the
variables allowed below. The answer is {"exitCode", "stdout", "stderr"}; a run past its time is killed with its whole
process group (exit code 137).

What protects the deployment is the signature, not the folder or the environment: there is no microVM here, and code
that set out to could still reach the function's own environment through the platform's other processes. So the key is
derived from BETTER_AUTH_SECRET, which never leaves the server (unlike CRON_SECRET, sent as a bearer by Vercel Cron),
it is bound to this deployment (a preview, or yesterday's deployment, cannot sign for it), and only the app's server
code signs, with code PyLab writes itself. Learner code never comes here: it goes to the Vercel Sandbox.
"""

import hashlib
import hmac
import json
import os
import re
import shutil
import signal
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
FILE_NAME = re.compile(r"[a-z_]{1,40}\.(py|json)")
# The trusted runner's scripts: harness.py (a graded run), scan.py (constructs), example.py (a lesson example).
SCRIPTS = frozenset({"harness.py", "scan.py", "example.py"})
PREFIX = ["-I", "-X", "utf8"]
ALLOWED_ENV = frozenset({"MALLOC_ARENA_MAX"})
SIGNING_CONTEXT = b"pylab trusted python v1"
STAMP = re.compile(r"[0-9]{1,12}")
MAC = re.compile(r"[0-9a-f]{64}")


def signing_key(secret, deployment):
    """The key requests are signed with: derived from BETTER_AUTH_SECRET and bound to one deployment."""
    return hmac.new(secret.encode("utf-8"), SIGNING_CONTEXT + b"\n" + deployment.encode("utf-8"), hashlib.sha256).digest()


def _verify(header, body, secret, deployment, now):
    """`X-PyLab-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>." + body>`, recent, by this deployment."""
    if not secret or not header or len(header) > 200:
        return False
    parts = dict(part.split("=", 1) for part in header.split(",") if "=" in part)
    stamp, given = parts.get("t", ""), parts.get("v1", "")
    if not STAMP.fullmatch(stamp) or not MAC.fullmatch(given) or abs(now - int(stamp)) > MAX_SKEW_S:
        return False
    expected = hmac.new(signing_key(secret, deployment), stamp.encode("ascii") + b"." + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, given)


def _not_dumpable():
    """Best effort: keep this process's memory and /proc/<pid>/environ from the programs it starts (same user)."""
    try:
        import ctypes

        ctypes.CDLL(None, use_errno=True).prctl(4, 0, 0, 0, 0)  # PR_SET_DUMPABLE, 0
    except (OSError, AttributeError):
        pass


if sys.platform == "linux" and __name__ != "__main__":
    _not_dumpable()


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
        if not isinstance(entry.get("path"), str) or not FILE_NAME.fullmatch(entry["path"]):
            raise BadRequest("file name")
        if entry["path"] in names:
            raise BadRequest("file name twice")
        names.add(entry["path"])
    args = request.get("args")
    if not isinstance(args, list) or not all(isinstance(arg, str) for arg in args):
        raise BadRequest("args")
    # Exactly `-I -X utf8 {workdir}/<script>.py {workdir}/<input>.json`: one of the runner's scripts on a JSON file
    # written by this request. Nothing else reaches the command line.
    if args[:3] != PREFIX or len(args) != 5:
        raise BadRequest("argument")
    script, data = (arg[len(WORKDIR) + 1 :] if arg.startswith(WORKDIR + "/") else "" for arg in args[3:])
    if script not in SCRIPTS or script not in names or not data.endswith(".json") or data not in names:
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
        argv = [sys.executable, *PREFIX, *(arg.replace(WORKDIR, workdir, 1) for arg in args[3:])]
        # Its own process group, so a timeout stops whatever the program started too.
        child = subprocess.Popen(
            argv,
            cwd=workdir,
            env=child_env(env),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            start_new_session=True,
        )
        try:
            out, err = child.communicate(timeout=timeout_ms / 1000)
            code = child.returncode
        except subprocess.TimeoutExpired:
            os.killpg(child.pid, signal.SIGKILL)
            try:
                out, err = child.communicate(timeout=2)
            except subprocess.TimeoutExpired:
                # Something left the group and still holds the pipes: stop waiting for it.
                child.stdout.close()
                child.stderr.close()
                child.wait()
                out, err = b"", b""
            code = 137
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
        try:
            declared = self.headers.get("Content-Length") or ""
            length = int(declared) if declared.isascii() and declared.isdigit() and len(declared) <= 9 else 0
            if length <= 0 or length > MAX_BODY:
                return self._answer(413, {"error": "body size"})
            body = self.rfile.read(length)
            secret = os.environ.get("BETTER_AUTH_SECRET")
            deployment = os.environ.get("VERCEL_DEPLOYMENT_ID") or ("" if os.environ.get("VERCEL") == "1" else "local")
            if not deployment:
                return self._answer(401, {"error": "unauthorized"})
            if not _verify(self.headers.get("X-PyLab-Signature"), body, secret, deployment, time.time()):
                return self._answer(401, {"error": "unauthorized"})
            try:
                request = parse(body)
            except BadRequest as error:
                return self._answer(400, {"error": f"bad request: {error}"})
            return self._answer(200, run(*request))
        except Exception:  # noqa: BLE001 - never a dropped connection: an answer, without details
            return self._answer(500, {"error": "failed"})

    def do_GET(self):  # noqa: N802
        return self._answer(405, {"error": "POST only"})

    def log_message(self, format, *args):  # noqa: A002 - quiet: the default logs every request line
        pass
