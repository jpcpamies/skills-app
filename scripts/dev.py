#!/usr/bin/env python3
"""Development server: the web app in a normal browser, without building the Mac app.

    python3 scripts/dev.py [--port 8766] [--fake]

Serves src/web and answers the commands the Swift shell answers (see src/main.swift),
so the page behaves like the real app. Settings and generated cards go to a throwaway
folder (--data), never to the real ones in Application Support.

--fake uses scripts/fake-claude instead of the real `claude`: canned answers, no account.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "src" / "web"
HOME = str(Path.home())
SKIPPED = {"node_modules", "__pycache__", ".git", ".trash", ".backups", ".venv", "venv", "dist", "build"}
KNOWN = [
    "~/.claude/skills",
    "~/.claude/scheduled-tasks",
    "~/.codex/skills",
    "~/Documents/Claude/Scheduled",
    "~/Library/Application Support/Claude/local-agent-mode-sessions/skills-plugin",
]

parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int, default=8766)
parser.add_argument("--fake", action="store_true")
parser.add_argument("--data", default=str(ROOT / "build" / "dev-data"))
ARGS = parser.parse_args()

DATA = Path(ARGS.data)
(DATA / "fichas").mkdir(parents=True, exist_ok=True)
STATE = DATA / "ajustes.json"
CLAUDE = str(ROOT / "scripts" / "fake-claude") if ARGS.fake else (os.environ.get("SKILLS_CLAUDE_BIN") or shutil.which("claude"))


def expand(path):
    return HOME + path[1:] if path == "~" or path.startswith("~/") else path


def readable(path):
    p = os.path.normpath(expand(path))
    roots = [expand(k) for k in KNOWN]
    try:
        folders = json.loads(STATE.read_text()).get("folders", {})
        roots += [expand(f) for lst in folders.values() for f in lst]
    except Exception:
        pass
    return any(p == os.path.normpath(r) or p.startswith(os.path.normpath(r) + "/") for r in roots)


def tree(root, depth):
    root = os.path.normpath(expand(root))
    if not os.path.isdir(root):
        return {"missing": True, "entries": []}
    entries = []

    def walk(directory, rel, level):
        try:
            names = sorted(os.listdir(directory))
        except OSError:
            return
        for name in names:
            if name == ".DS_Store" or name in SKIPPED:
                continue
            full = os.path.join(directory, name)
            r = name if not rel else rel + "/" + name
            try:
                st = os.lstat(full)
            except OSError:
                continue
            entry = {"rel": r, "mtime": st.st_mtime * 1000}
            if os.path.islink(full):
                entry["link"] = os.path.realpath(full)
                entry["dir"] = os.path.isdir(full)
            elif os.path.isdir(full):
                entry["dir"] = True
                entries.append(entry)
                if level < depth and not name.startswith("."):
                    walk(full, r, level + 1)
                continue
            else:
                entry["dir"] = False
                entry["size"] = st.st_size
            entries.append(entry)

    walk(root, "", 1)
    return {"missing": False, "root": root, "entries": entries}


def claude_run(prompt, system, model):
    if not CLAUDE:
        return {"ok": False, "error": "no-cli"}
    cmd = [CLAUDE, "-p", "--model", model, "--safe-mode", "--strict-mcp-config", "--tools", "", "--no-session-persistence",
           "--system-prompt", system, "--output-format", "json"]
    env = {k: v for k, v in os.environ.items() if k not in ("ANTHROPIC_API_KEY", "CLAUDECODE")}
    try:
        out = subprocess.run(cmd, input=prompt, capture_output=True, text=True, timeout=300, env=env, cwd=str(DATA))
        data = json.loads(out.stdout[out.stdout.index("{"):])
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": "failed", "detail": str(exc)[:300]}
    text = data.get("result") or ""
    if data.get("is_error"):
        low = text.lower()
        code = "login" if ("authenticate" in low or "login" in low) else "limit" if "limit" in low else "failed"
        return {"ok": False, "error": code, "detail": text}
    return {"ok": True, "text": text}


def handle(cmd, a):
    (DATA / "fichas").mkdir(parents=True, exist_ok=True)  # build.sh wipes build/, where this lives by default
    if cmd == "state.load":
        return STATE.read_text() if STATE.exists() else ""
    if cmd == "state.save":
        STATE.write_text(a["json"])
        return True
    if cmd == "cache.load":
        return {p.stem: p.read_text() for p in (DATA / "fichas").glob("*.json")}
    if cmd == "cache.save":
        (DATA / "fichas" / (a["key"] + ".json")).write_text(a["json"])
        return True
    if cmd == "cache.clear":
        for p in (DATA / "fichas").glob("*.json"):
            p.unlink()
        return True
    if cmd == "folder.pick":
        # No file dialog in a browser: the folder to "pick" comes from the environment.
        return os.environ.get("SKILLS_DEV_FOLDER_" + ("GROKBOT" if "Grokbot" in a.get("message", "") else "CHATGPT" if "ChatGPT" in a.get("message", "") else "CLAUDE"))
    if cmd == "fs.tree":
        if not readable(a["root"]):
            raise ValueError("Carpeta fuera de las que has añadido.")
        return tree(a["root"], a.get("depth", 5))
    if cmd == "fs.read":
        out = {}
        for path in a.get("paths", []):
            if readable(path):
                try:
                    out[path] = Path(expand(path)).read_text(errors="replace")[: a.get("cap", 200000)]
                except OSError:
                    pass
        return out
    if cmd in ("tasks.schedule", "tasks.cloud", "folders.suggest"):
        # Only the Mac app looks at these; here every task is listed without its timetable.
        return {"tasks.schedule": {"found": False, "tasks": []}, "tasks.cloud": {"ok": True, "tasks": []}, "folders.suggest": []}[cmd]
    if cmd == "skill.archive":
        src, dst = os.path.realpath(expand(a["from"])), os.path.normpath(expand(a["to"]))
        allowed = json.loads(STATE.read_text()).get("writeAllowed", []) if STATE.exists() else []
        if not readable(a["from"]) or not any(dst.startswith(os.path.normpath(expand(r)) + "/") for r in allowed):
            raise ValueError("No has dado permiso para escribir en esa carpeta.")
        if os.environ.get("SKILLS_DEV_WRITE_ROOT"):  # tests: never touch the real repository
            dst = os.environ["SKILLS_DEV_WRITE_ROOT"] + dst
        if os.path.exists(dst):
            raise ValueError("Ya existe una carpeta con ese nombre en el destino.")
        shutil.copytree(src, dst, ignore=shutil.ignore_patterns(*SKIPPED, '.DS_Store'))
        return dst
    if cmd == "claude.status":
        return {"installed": bool(CLAUDE), "path": CLAUDE or "", "loggedIn": True}
    if cmd == "claude.login":
        import time
        time.sleep(2.5)  # stands for the time spent in the browser
        return {"ok": True}
    if cmd == "claude.run":
        return claude_run(a["prompt"], a.get("system", ""), a.get("model", "claude-sonnet-5-5"))
    if cmd == "app.info":
        return {"version": "dev", "statePath": str(STATE), "cachePath": str(DATA / "fichas"), "home": HOME}
    if cmd in ("file.reveal", "url.open", "app.open", "clipboard.write", "claude.cancel", "claude.login.cancel", "claude.cancel.all", "app.reload", "app.restart"):
        print("[dev]", cmd, a)
        return True
    raise ValueError("unknown command: " + cmd)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass

    def do_POST(self):
        # JSON only: a page from another site cannot send it without a preflight, which is never answered.
        if self.path != "/__native" or "application/json" not in self.headers.get("Content-Type", ""):
            self.send_error(404)
            return
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        try:
            payload = {"result": handle(body.get("cmd"), body.get("args") or {})}
        except Exception as exc:  # noqa: BLE001
            payload = {"error": str(exc)}
        data = json.dumps(payload).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    print(f"Skills (dev) → http://localhost:{ARGS.port}/   claude: {CLAUDE or 'no encontrado'}   datos: {DATA}", flush=True)
    try:
        ThreadingHTTPServer(("127.0.0.1", ARGS.port), Handler).serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)
