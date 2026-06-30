# SecureFlow Backend Codebase

## Folder Structure
```
backend/
├── agent/
│   ├── __init__.py
│   ├── orchestrator.py
│   ├── prompts.py
│   └── workspace.py
├── config.py
├── firewall/
│   ├── __init__.py
│   ├── audit.py
│   ├── guard.py
│   └── rules.py
├── llm/
│   ├── __init__.py
│   ├── base.py
│   ├── ollama_provider.py
│   └── registry.py
├── main.py
├── requirements.txt
├── routers/
│   ├── __init__.py
│   ├── approvals.py
│   ├── chat.py
│   ├── files.py
│   ├── logs.py
│   ├── rules.py
│   └── settings.py
├── state.py
├── storage/
│   └── data.json
├── test_backend.py
└── ws.py
```

## Source Code

### `backend/agent/__init__.py`
```python

```

### `backend/agent/orchestrator.py`
```python
"""
The agent orchestrator: one async generator function, no framework.

Each iteration:
  1. Cheaply finds relevant existing files (small LLM call over filenames
     only, or none if the workspace is empty).
  2. Makes ONE LLM call with the task, file tree, relevant file contents,
     and progress so far, asking for exactly one next file action (or
     "done"), as a single structured JSON response.
  3. Submits that action to the SecureFlow firewall — the only path to
     actually touching the workspace.
  4. Writes/deletes the file if (and only if) the firewall allows it.
  5. Yields a StepRecord describing what happened, then loops.

A rejected or failed step does not crash the task: it's recorded and the
loop continues, so the model can see what happened and adjust.
"""

import uuid
from typing import AsyncIterator

import config
import state
from agent import prompts, workspace
from firewall import guard
from llm.registry import get_provider


async def _get_relevant_files(user_request: str, tree: list[str], history_summary: str) -> list[str]:
    if not tree:
        return []

    provider = get_provider()
    messages = prompts.build_relevance_prompt(user_request, tree, history_summary)
    try:
        raw = await provider.chat(messages, json_mode=True)
        import json
        data = json.loads(raw)
        files = data.get("relevant_files", [])
        # Only keep files that actually exist in the tree — don't trust
        # the model blindly.
        tree_set = set(tree)
        return [f for f in files if f in tree_set][:5]
    except Exception:
        # If the relevance pass fails for any reason, fail safe: read
        # nothing extra rather than crash the step. The main step prompt
        # still has the full file tree to work from.
        return []


async def run_task(task_id: str, user_request: str) -> AsyncIterator[dict]:
    settings = config.get_settings()
    max_steps = settings.get("max_steps_per_task", 25)

    history: list[dict] = []

    for step_number in range(1, max_steps + 1):
        task = state.active_task
        if task is not None and task.cancel_requested:
            yield {"step_number": step_number, "reason": "Task stopped by user.",
                   "filename": None, "action": None, "check_id": None,
                   "decision": None, "done": True}
            return

        tree = workspace.list_tree()
        history_summary = prompts.summarize_history(history)

        relevant_files = await _get_relevant_files(user_request, tree, history_summary)
        relevant_contents = {}
        for f in relevant_files:
            try:
                relevant_contents[f] = workspace.read(f)
            except FileNotFoundError:
                continue

        provider = get_provider()
        messages = prompts.build_step_prompt(
            system_prompt=settings.get("system_prompt", ""),
            user_request=user_request,
            tree=tree,
            relevant_contents=relevant_contents,
            history_summary=history_summary,
        )

        try:
            raw = await provider.chat(messages, json_mode=True)
            step = prompts.parse_step_response(raw)
        except Exception as exc:
            record = {
                "step_number": step_number,
                "reason": f"Model response could not be parsed: {exc}",
                "filename": None, "action": None, "check_id": None,
                "decision": "error", "done": False,
            }
            history.append(record)
            yield record
            continue

        if step["done"]:
            record = {
                "step_number": step_number, "reason": step["reason"],
                "filename": None, "action": None, "check_id": None,
                "decision": None, "done": True,
            }
            yield record
            return

        tool_name = "delete_file" if step["action"] == "delete" else "write_file"
        check_id = uuid.uuid4().hex[:8]

        decision = await guard.require_approval(
            tool_name, {"filename": step["filename"], "content": step.get("content", "")}
        )

        if decision.allowed:
            try:
                if step["action"] == "delete":
                    workspace.delete(step["filename"])
                else:
                    workspace.write(step["filename"], step.get("content", ""))
                final_decision = "allow"
            except Exception as exc:
                final_decision = f"error: {exc}"
        else:
            final_decision = decision.reason or "block"

        record = {
            "step_number": step_number,
            "reason": step["reason"],
            "filename": step["filename"],
            "action": step["action"],
            "check_id": check_id,
            "decision": final_decision,
            "done": False,
        }
        history.append(record)
        yield record

    # Hit max_steps_per_task without the model signalling done.
    yield {
        "step_number": max_steps + 1,
        "reason": f"Stopped after reaching the {max_steps}-step limit for this task.",
        "filename": None, "action": None, "check_id": None,
        "decision": None, "done": True,
    }
```

### `backend/agent/prompts.py`
```python
"""
Prompt construction for the agent loop. One call per step (see
SYSTEM_DESIGN.md §4): the model is given the task, the file tree, the
contents of files judged relevant, and what's happened so far, and must
respond with exactly one JSON object describing the next single file
action — or that the task is done.

Kept deliberately plain: string templates, no templating engine, no
prompt-management abstraction. This is the one place prompt wording lives;
edit here, nowhere else.
"""

import json

RESPONSE_SCHEMA_HINT = """Respond with ONLY a single JSON object, no other text, matching exactly one of these two shapes:

If there is a next file to create, modify, or delete:
{
  "done": false,
  "filename": "relative/path/to/file.ext",
  "action": "create" | "modify" | "delete",
  "reason": "one short sentence explaining why this file, now",
  "content": "the full file content (omit or use empty string for action=delete)"
}

If the task is already fully complete:
{
  "done": true,
  "reason": "one short sentence explaining why the task is complete"
}

Rules:
- Exactly ONE file per response. Never describe more than one file.
- "content" must be the file's COMPLETE content, not a diff or partial snippet.
- "reason" is shown directly to the user — keep it short and plain, not internal reasoning.
- Do not wrap the JSON in markdown code fences. Output raw JSON only."""


def build_relevance_prompt(user_request: str, tree: list[str], history_summary: str) -> list[dict]:
    """A small, separate call: 'which existing files (if any) should you
    look at before deciding the next step?' Kept intentionally cheap —
    it only ever sees filenames, never content."""
    tree_text = "\n".join(tree) if tree else "(workspace is empty)"
    system = (
        "You are selecting which existing files are relevant to read before "
        "deciding the next coding step. Respond with ONLY a JSON object: "
        '{"relevant_files": ["path1", "path2"]} — use an empty list if none '
        "are relevant or the workspace is empty. Pick at most 5 files."
    )
    user = (
        f"Task: {user_request}\n\n"
        f"Current workspace files:\n{tree_text}\n\n"
        f"Progress so far:\n{history_summary or '(nothing yet)'}\n\n"
        "Which files, if any, are relevant to read before deciding the next step?"
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]


def build_step_prompt(
    system_prompt: str,
    user_request: str,
    tree: list[str],
    relevant_contents: dict[str, str],
    history_summary: str,
) -> list[dict]:
    tree_text = "\n".join(tree) if tree else "(workspace is empty)"

    if relevant_contents:
        files_text = "\n\n".join(
            f"--- {path} ---\n{content}" for path, content in relevant_contents.items()
        )
    else:
        files_text = "(no existing files were relevant to this step)"

    user = (
        f"Task: {user_request}\n\n"
        f"Current workspace files:\n{tree_text}\n\n"
        f"Relevant file contents:\n{files_text}\n\n"
        f"Progress so far:\n{history_summary or '(nothing yet — this is the first step)'}\n\n"
        f"{RESPONSE_SCHEMA_HINT}"
    )

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user},
    ]


def summarize_history(history: list[dict]) -> str:
    """Turns prior StepRecords into a short text block for the next
    prompt. Plain text, not JSON — this is what the model reads, not what
    it parses."""
    if not history:
        return ""
    lines = []
    for rec in history:
        if rec.get("done"):
            continue
        status = rec.get("decision") or "pending"
        lines.append(
            f"Step {rec['step_number']}: {rec['action']} {rec['filename']} "
            f"({status}) — {rec['reason']}"
        )
    return "\n".join(lines)


def parse_step_response(raw: str) -> dict:
    """Parses and minimally validates the model's JSON response. Raises
    ValueError on anything that doesn't match the expected single-file
    shape — callers should treat that as a step failure, not crash the
    whole task."""
    text = raw.strip()
    # Be lenient about accidental code fences even though we asked for none.
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()

    data = json.loads(text)

    if not isinstance(data, dict):
        raise ValueError("Model response was not a JSON object")

    if data.get("done") is True:
        return {"done": True, "reason": data.get("reason", "Task complete.")}

    filename = data.get("filename")
    action = data.get("action")
    if not filename or not isinstance(filename, str):
        raise ValueError("Response missing a single string 'filename'")
    if action not in ("create", "modify", "delete"):
        raise ValueError(f"Invalid action: {action!r}")

    return {
        "done": False,
        "filename": filename,
        "action": action,
        "reason": data.get("reason", ""),
        "content": data.get("content", "") if action != "delete" else "",
    }
```

### `backend/agent/workspace.py`
```python
"""
The only module allowed to touch the workspace filesystem. Every path is
resolved against the current workspace_dir setting and checked to stay
inside it — no '..' traversal out of the sandbox.

Five functions total. No shell execution, no arbitrary commands.
"""

from pathlib import Path

import config

# Skip noisy directories when listing/searching so prompts don't fill up
# with junk the agent shouldn't care about.
IGNORED_DIR_NAMES = {".git", "__pycache__", "node_modules", ".venv", "venv"}


def _workspace_root() -> Path:
    settings = config.get_settings()
    root = Path(__file__).parent.parent / settings["workspace_dir"]
    root.mkdir(parents=True, exist_ok=True)
    return root.resolve()


def _resolve(filename: str) -> Path:
    """Resolve `filename` inside the workspace root; raise if it would
    escape the sandbox."""
    root = _workspace_root()
    candidate = (root / filename).resolve()
    if root not in candidate.parents and candidate != root:
        raise ValueError(f"Path escapes workspace sandbox: {filename!r}")
    return candidate


def list_tree() -> list[str]:
    """Returns a flat, sorted list of file paths relative to the workspace
    root (directories are implied by path separators, not listed
    separately)."""
    root = _workspace_root()
    paths = []
    for p in root.rglob("*"):
        if p.is_file() and not any(part in IGNORED_DIR_NAMES for part in p.parts):
            paths.append(str(p.relative_to(root)))
    return sorted(paths)


def read(filename: str) -> str:
    path = _resolve(filename)
    if not path.exists() or not path.is_file():
        raise FileNotFoundError(f"File not found: {filename}")
    return path.read_text(encoding="utf-8", errors="replace")


def write(filename: str, content: str) -> None:
    path = _resolve(filename)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def delete(filename: str) -> None:
    path = _resolve(filename)
    if path.exists() and path.is_file():
        path.unlink()


def search_files(query: str, max_results: int = 15) -> list[dict]:
    """
    Finds files whose name contains `query`, or whose content contains
    `query`. Returns a list of {"path": str, "match": "filename"|"content",
    "snippet": str|None}, capped at max_results — this is meant to help the
    agent narrow down which files are relevant without reading the whole
    workspace, not to be a full-text search engine.
    """
    if not query.strip():
        return []

    query_lower = query.lower()
    results: list[dict] = []
    root = _workspace_root()

    for rel_path in list_tree():
        if len(results) >= max_results:
            break

        if query_lower in rel_path.lower():
            results.append({"path": rel_path, "match": "filename", "snippet": None})
            continue

        try:
            text = (root / rel_path).read_text(encoding="utf-8", errors="replace")
        except (OSError, UnicodeDecodeError):
            continue

        idx = text.lower().find(query_lower)
        if idx != -1:
            start = max(0, idx - 40)
            end = min(len(text), idx + len(query) + 40)
            snippet = text[start:end].replace("\n", " ")
            results.append({"path": rel_path, "match": "content", "snippet": snippet})

    return results
```

### `backend/config.py`
```python
"""
Config — the single source of truth for everything persisted to disk.

storage/data.json holds settings, tool rules, and the audit log. Every
mutation here writes the whole file back to disk immediately. This is a
local, single-user app with a tiny amount of state, so there's no need for
anything fancier than "read it all in, write it all out."

Nothing outside this module should touch storage/data.json directly.
"""

import json
import threading
from pathlib import Path
from typing import Any

DATA_PATH = Path(__file__).parent / "storage" / "data.json"

_lock = threading.Lock()
_data: dict[str, Any] = {}


def _load() -> dict:
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _save() -> None:
    with open(DATA_PATH, "w", encoding="utf-8") as f:
        json.dump(_data, f, indent=2)


def init() -> None:
    """Load data.json into memory. Call once at startup."""
    global _data
    with _lock:
        _data = _load()


# ── Settings ──────────────────────────────────────────────────────────────

def get_settings() -> dict:
    with _lock:
        return dict(_data["settings"])


def update_settings(partial: dict) -> dict:
    """Merge partial into current settings, persist, return the new full settings."""
    with _lock:
        _data["settings"].update(partial)
        _save()
        return dict(_data["settings"])


# ── Rules ─────────────────────────────────────────────────────────────────

def get_rules() -> dict:
    with _lock:
        return dict(_data["rules"])


def get_rule(tool: str) -> str:
    with _lock:
        return _data["rules"].get(tool, "allow")


def update_rules(partial: dict) -> dict:
    with _lock:
        _data["rules"].update(partial)
        _save()
        return dict(_data["rules"])


# ── Audit log ─────────────────────────────────────────────────────────────

def get_audit_log() -> list:
    with _lock:
        return list(_data["audit_log"])


def append_audit(entry: dict) -> None:
    with _lock:
        _data["audit_log"].append(entry)
        _save()


def update_audit(check_id: str, decision: str, reason: str = "") -> None:
    """Find the most recent 'pending' entry for check_id and resolve it."""
    with _lock:
        for rec in reversed(_data["audit_log"]):
            if rec["check_id"] == check_id and rec["decision"] == "pending":
                rec["decision"] = decision
                rec["reason"] = reason
                break
        _save()


def clear_audit() -> None:
    with _lock:
        _data["audit_log"] = []
        _save()
```

### `backend/firewall/__init__.py`
```python

```

### `backend/firewall/audit.py`
```python
"""Thin wrappers around config's audit log persistence, adding timestamps."""

from datetime import datetime, timezone

import config


def _now() -> str:
    return datetime.now(timezone.utc).isoformat() + "Z"


def log_check(check_id: str, tool: str, arguments: dict, decision: str, reason: str = "") -> None:
    config.append_audit({
        "check_id": check_id,
        "tool": tool,
        "arguments": arguments,
        "decision": decision,
        "reason": reason,
        "timestamp": _now(),
    })


def update_check(check_id: str, decision: str, reason: str = "") -> None:
    config.update_audit(check_id, decision, reason)


def get_log() -> list:
    return config.get_audit_log()


def clear_log() -> None:
    config.clear_audit()
```

### `backend/firewall/guard.py`
```python
"""
SecureFlow's approval gate — the one and only path to modifying the
workspace.

require_approval(tool, arguments) looks up the tool's current rule:
  - "allow"   -> returns immediately, logged.
  - "block"   -> returns immediately, logged, caller must not act.
  - "pending" -> creates an asyncio.Future, registers it in
                 state.pending_checks, pushes a WebSocket update so the
                 frontend's Approval Center shows it right away, then
                 awaits the Future. POST /api/decide/{check_id} resolves
                 that Future directly — no polling on either side.
"""

import asyncio
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

import state
import ws
from firewall import audit, rules


@dataclass
class Decision:
    allowed: bool
    reason: str = ""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat() + "Z"


def _make_check_id() -> str:
    return uuid.uuid4().hex[:8]


async def require_approval(tool: str, arguments: dict) -> Decision:
    rule = rules.get_rule(tool)
    check_id = _make_check_id()

    if rule == "allow":
        audit.log_check(check_id, tool, arguments, "allow")
        return Decision(allowed=True)

    if rule == "block":
        reason = f"{tool} is blocked by current tool rules"
        audit.log_check(check_id, tool, arguments, "block", reason)
        return Decision(allowed=False, reason=reason)

    # rule == "pending" -> hold for a human decision
    future: asyncio.Future = asyncio.get_event_loop().create_future()

    pending = state.PendingCheck(
        check_id=check_id,
        tool=tool,
        arguments=arguments,
        timestamp=_now(),
        future=future,
    )
    state.pending_checks[check_id] = pending
    audit.log_check(check_id, tool, arguments, "pending")
    await ws.broadcast("pending_updated", state.get_pending_list())

    decision_str, reason = await future  # resolved by routers/approvals.py

    audit.update_check(check_id, decision_str, reason)
    state.pending_checks.pop(check_id, None)
    await ws.broadcast("pending_updated", state.get_pending_list())

    return Decision(allowed=(decision_str == "allow"), reason=reason)


def resolve_pending(check_id: str, decision: str, reason: str = "") -> bool:
    """Called by the /api/decide/{check_id} HTTP handler. Returns False if
    the check_id doesn't exist (already resolved, or never existed)."""
    pending = state.pending_checks.get(check_id)
    if pending is None:
        return False
    if not pending.future.done():
        pending.future.set_result((decision, reason))
    return True
```

### `backend/firewall/rules.py`
```python
"""Thin lookup over config's persisted rules."""

import config


def get_rule(tool: str) -> str:
    """Returns 'allow' | 'block' | 'pending' for a given tool name.
    Defaults to 'allow' if the tool has no explicit rule."""
    return config.get_rule(tool)
```

### `backend/llm/__init__.py`
```python

```

### `backend/llm/base.py`
```python
"""
The entire surface area the agent orchestrator is allowed to depend on for
talking to an LLM. Adding a new provider (Anthropic, OpenAI, Gemini) later
means writing one new class that implements this interface and registering
it in registry.py — orchestrator.py never imports a concrete provider.
"""

from abc import ABC, abstractmethod


class LLMProvider(ABC):
    @abstractmethod
    async def chat(self, messages: list[dict], json_mode: bool = False) -> str:
        """
        Single-turn completion. `messages` is a standard list of
        {"role": "system"|"user"|"assistant", "content": str} dicts.

        If json_mode is True, the provider should ask the underlying model
        to constrain its output to valid JSON (Ollama: format="json").
        Callers are still responsible for parsing/validating the result.
        """
        raise NotImplementedError

    @abstractmethod
    async def list_models(self) -> list[str]:
        """Returns available model names, for populating the Settings
        model dropdown in the frontend."""
        raise NotImplementedError
```

### `backend/llm/ollama_provider.py`
```python
"""
Ollama implementation of LLMProvider. Talks to a local Ollama server over
its REST API. base_url and model are read from current settings at call
time (passed in by registry.get_provider()) so changing them in the
Settings tab takes effect on the very next request — no restart needed.
"""

import httpx

from llm.base import LLMProvider

# Local Ollama can be slow on bigger models / longer generations; give it
# room rather than timing out mid-generation.
REQUEST_TIMEOUT = 180.0


class OllamaProvider(LLMProvider):
    def __init__(self, base_url: str, model: str):
        self.base_url = base_url.rstrip("/")
        self.model = model

    async def chat(self, messages: list[dict], json_mode: bool = False) -> str:
        payload = {
            "model": self.model,
            "messages": messages,
            "stream": False,
        }
        if json_mode:
            payload["format"] = "json"

        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT) as client:
            resp = await client.post(f"{self.base_url}/api/chat", json=payload)
            resp.raise_for_status()
            data = resp.json()

        return data.get("message", {}).get("content", "") or ""

    async def list_models(self) -> list[str]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{self.base_url}/api/tags")
            resp.raise_for_status()
            data = resp.json()

        return [m["name"] for m in data.get("models", [])]
```

### `backend/llm/registry.py`
```python
"""
Provider factory. v1 only registers "ollama"; adding a new provider later
is one new entry here plus one new file in this package — nothing else in
the app needs to change.
"""

import config
from llm.base import LLMProvider
from llm.ollama_provider import OllamaProvider

PROVIDERS = {
    "ollama": OllamaProvider,
}


def get_provider() -> LLMProvider:
    settings = config.get_settings()
    name = settings.get("llm_provider", "ollama")
    cls = PROVIDERS.get(name)
    if cls is None:
        raise ValueError(f"Unknown LLM provider: {name!r}")

    if name == "ollama":
        return cls(base_url=settings["ollama_url"], model=settings["llm_model"])

    # Future providers will likely need different constructor args
    # (e.g. api_key instead of base_url) — handled here, per-provider,
    # when they're added.
    return cls(base_url=settings.get("ollama_url", ""), model=settings["llm_model"])
```

### `backend/main.py`
```python
"""
SecureFlow backend entrypoint.

uvicorn main:app --reload --port 8000
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

import config
import ws
from routers import approvals, chat, files, logs, rules, settings

app = FastAPI(title="SecureFlow", version="1.0.0")

# Local-only tool: the frontend dev server runs on a different port, so we
# need CORS, but there's no need for anything beyond "allow my own
# frontend during local development."
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router)
app.include_router(approvals.router)
app.include_router(files.router)
app.include_router(settings.router)
app.include_router(rules.router)
app.include_router(logs.router)


@app.on_event("startup")
async def on_startup():
    config.init()


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws.connect(websocket)
    try:
        while True:
            # Push-only channel — we still need to await something so the
            # connection stays open and disconnects are detected.
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws.disconnect(websocket)


@app.get("/api/health")
async def health():
    return {"status": "ok"}
```

### `backend/requirements.txt`
```text
fastapi==0.115.0
uvicorn[standard]==0.32.0
httpx==0.27.2
pydantic==2.9.2
websockets==13.1

```

### `backend/routers/__init__.py`
```python

```

### `backend/routers/approvals.py`
```python
"""GET /api/pending and POST /api/decide/{check_id} — the human side of the
SecureFlow approval gate."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import state
from firewall import guard

router = APIRouter(prefix="/api", tags=["approvals"])


class DecisionRequest(BaseModel):
    decision: str  # "allow" | "block"
    reason: str | None = ""


@router.get("/pending")
async def list_pending():
    return state.get_pending_list()


@router.post("/decide/{check_id}")
async def decide(check_id: str, body: DecisionRequest):
    if body.decision not in ("allow", "block"):
        raise HTTPException(status_code=400, detail="decision must be 'allow' or 'block'")

    resolved = guard.resolve_pending(check_id, body.decision, body.reason or "")
    if not resolved:
        raise HTTPException(status_code=404, detail="Unknown or already-resolved check_id")

    return {"check_id": check_id, "decision": body.decision}
```

### `backend/routers/chat.py`
```python
"""
POST /api/chat/task starts an agent task as a background asyncio task and
returns immediately with a task_id; step-by-step progress is pushed over
the WebSocket ('step' events) as the orchestrator yields, not returned in
this response. POST /api/chat/stop/{task_id} requests cancellation.
"""

import asyncio
import uuid

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import state
import ws
from agent.orchestrator import run_task

router = APIRouter(prefix="/api/chat", tags=["chat"])


class TaskRequest(BaseModel):
    request: str


class TaskResponse(BaseModel):
    task_id: str


async def _run_and_broadcast(task_id: str, user_request: str) -> None:
    try:
        async for record in run_task(task_id, user_request):
            await ws.broadcast("step", record)
            if record.get("filename") and record.get("decision") in ("allow",):
                from agent import workspace
                await ws.broadcast("files_updated", workspace.list_tree())
            if record.get("done"):
                state.active_task.status = "done"
                await ws.broadcast("task_status", state.active_task.to_dict())
                return
        state.active_task.status = "done"
        await ws.broadcast("task_status", state.active_task.to_dict())
    except asyncio.CancelledError:
        if state.active_task is not None:
            state.active_task.status = "stopped"
            await ws.broadcast("task_status", state.active_task.to_dict())
        raise
    except Exception as exc:
        if state.active_task is not None:
            state.active_task.status = "error"
            await ws.broadcast("task_status", state.active_task.to_dict())
        await ws.broadcast("step", {
            "step_number": -1, "reason": f"Task failed: {exc}",
            "filename": None, "action": None, "check_id": None,
            "decision": "error", "done": True,
        })


@router.post("/task", response_model=TaskResponse)
async def start_task(body: TaskRequest):
    if state.active_task is not None and state.active_task.status == "running":
        raise HTTPException(status_code=409, detail="A task is already running. Stop it first.")

    task_id = uuid.uuid4().hex[:8]
    state.active_task = state.TaskState(task_id=task_id, user_request=body.request)

    asyncio.create_task(_run_and_broadcast(task_id, body.request))
    return TaskResponse(task_id=task_id)


@router.post("/stop/{task_id}")
async def stop_task(task_id: str):
    if state.active_task is None or state.active_task.task_id != task_id:
        raise HTTPException(status_code=404, detail="No such running task.")
    state.active_task.cancel_requested = True
    return {"status": "stopping"}
```

### `backend/routers/files.py`
```python
"""GET /api/files (tree) and GET /api/files/content?path=... (read one
file). Read-only — writes only ever happen via the agent + firewall."""

from fastapi import APIRouter, HTTPException, Query

from agent import workspace

router = APIRouter(prefix="/api/files", tags=["files"])


@router.get("")
async def get_tree():
    return {"tree": workspace.list_tree()}


@router.get("/content")
async def get_content(path: str = Query(...)):
    try:
        content = workspace.read(path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"File not found: {path}")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"path": path, "content": content}
```

### `backend/routers/logs.py`
```python
"""GET/DELETE /api/logs — the Audit Log tab's backing endpoint."""

from fastapi import APIRouter

from firewall import audit

router = APIRouter(prefix="/api/logs", tags=["logs"])


@router.get("")
async def get_logs():
    return audit.get_log()


@router.delete("")
async def clear_logs():
    audit.clear_log()
    return {"cleared": True}
```

### `backend/routers/rules.py`
```python
"""GET/PUT /api/rules — the Tool Permissions tab's backing endpoint."""

from fastapi import APIRouter
from pydantic import BaseModel

import config

router = APIRouter(prefix="/api/rules", tags=["rules"])

VALID_DECISIONS = {"allow", "block", "pending"}


class RulesUpdate(BaseModel):
    read_file: str | None = None
    write_file: str | None = None
    delete_file: str | None = None
    list_files: str | None = None
    search_files: str | None = None


@router.get("")
async def get_rules():
    return config.get_rules()


@router.put("")
async def update_rules(body: RulesUpdate):
    partial = {
        k: v for k, v in body.model_dump().items()
        if v is not None and v in VALID_DECISIONS
    }
    return config.update_rules(partial)
```

### `backend/routers/settings.py`
```python
"""GET/PUT /api/settings, GET /api/settings/models. Everything the
frontend's Settings tab needs — no env files, no restarts."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import config
from llm.registry import get_provider

router = APIRouter(prefix="/api/settings", tags=["settings"])


class SettingsUpdate(BaseModel):
    llm_provider: str | None = None
    llm_model: str | None = None
    ollama_url: str | None = None
    system_prompt: str | None = None
    workspace_dir: str | None = None
    max_steps_per_task: int | None = None


@router.get("")
async def get_settings():
    return config.get_settings()


@router.put("")
async def update_settings(body: SettingsUpdate):
    partial = {k: v for k, v in body.model_dump().items() if v is not None}
    return config.update_settings(partial)


@router.get("/models")
async def list_models():
    try:
        provider = get_provider()
        models = await provider.list_models()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not reach Ollama: {exc}")
    return {"models": models}
```

### `backend/state.py`
```python
"""
In-memory runtime state. Nothing here is persisted — it's gone on restart,
which is fine: pending approvals and a running task are tied to a live
process, not something that should survive a backend restart anyway.

This module owns three global, process-wide singletons:
  - pending_checks: approvals currently awaiting a human decision
  - active_task:    the agent task currently running, if any
  - ws_connections: open WebSocket connections to push events to
"""

import asyncio
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class PendingCheck:
    check_id: str
    tool: str
    arguments: dict
    timestamp: str
    future: "asyncio.Future"

    def to_public_dict(self) -> dict:
        """Shape returned to the frontend — never includes the Future."""
        return {
            "check_id": self.check_id,
            "tool": self.tool,
            "arguments": self.arguments,
            "timestamp": self.timestamp,
        }


@dataclass
class StepRecord:
    step_number: int
    reason: str
    filename: Optional[str] = None
    action: Optional[str] = None  # "create" | "modify" | "delete" | None for the final "done" step
    check_id: Optional[str] = None
    decision: Optional[str] = None
    done: bool = False

    def to_dict(self) -> dict:
        return {
            "step_number": self.step_number,
            "reason": self.reason,
            "filename": self.filename,
            "action": self.action,
            "check_id": self.check_id,
            "decision": self.decision,
            "done": self.done,
        }


@dataclass
class TaskState:
    task_id: str
    user_request: str
    status: str = "running"  # running | done | stopped | error
    cancel_requested: bool = False

    def to_dict(self) -> dict:
        return {
            "task_id": self.task_id,
            "user_request": self.user_request,
            "status": self.status,
        }


# ── Global singletons ───────────────────────────────────────────────────────

pending_checks: dict[str, PendingCheck] = {}
active_task: Optional[TaskState] = None
ws_connections: set = set()


def get_pending_list() -> list[dict]:
    return [
        pc.to_public_dict()
        for pc in pending_checks.values()
    ]
```

### `backend/storage/data.json`
```json
{
  "settings": {
    "llm_provider": "ollama",
    "llm_model": "qwen2.5:7b",
    "ollama_url": "http://localhost:11434",
    "workspace_dir": "workspace",
    "system_prompt": "You are SecureFlow Assistant, a careful coding agent. You work inside a local project workspace, one file at a time. For each step you are given the current file tree and the contents of files judged relevant to the task. You must respond with a single JSON object describing exactly one file to create, modify, or delete next -- never more than one. If the task is already complete, respond with done=true instead. Keep your 'reason' field short and user-facing (one sentence), never raw chain-of-thought.",
    "max_steps_per_task": 25
  },
  "rules": {
    "read_file": "allow",
    "write_file": "pending",
    "delete_file": "pending",
    "list_files": "allow",
    "search_files": "allow"
  },
  "audit_log": [
    {
      "check_id": "48b9004b",
      "tool": "write_file",
      "arguments": {
        "filename": "index.html",
        "content": "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n  <title>Hello! I'm SecureFlow Assistant</title>\n  <style>\n    @keyframes fadeIn {\n      from { opacity: 0; transform: translateY(20px); }\n      to { opacity: 1; transform: translateY(0); }\n    }\n    \n    body {\n      font-family: 'Arial', sans-serif;\n      background: linear-gradient(135deg, #667eea, #764ba2);\n      min-height: 100vh;\n      display: flex;\n      justify-content: center;\n      align-items: center;\n      margin: 0;\n    }\n    \n    .container {\n      text-align: center;\n      color: white;\n    }\n    \n    h1 {\n      font-size: 3rem;\n      animation: fadeIn 1.5s ease-out;\n    }\n    \n    p {\n      font-size: 1.2rem;\n      max-width: 600px;\n      animation: fadeIn 1.5s ease-out 0.5s backwards;\n    }\n  </style>\n</head>\n<body>\n  <div class=\"container\">\n    <h1>Hello! I'm SecureFlow Assistant</h1>\n    <p>I'm your careful coding agent, helping you write code one file at a time. Just tell me what you'd like to build!</p>\n  </div>\n</body>\n</html>"
      },
      "decision": "pending",
      "reason": "",
      "timestamp": "2026-06-30T02:02:32.005259+00:00Z"
    },
    {
      "check_id": "20abe4ff",
      "tool": "write_file",
      "arguments": {
        "filename": "ollama.html",
        "content": "<html>\n<head>\n<title>SecureFlow Assistant</title>\n</head>\n<body>\n<h1>About SecureFlow Assistant</h1>\n<p>I am a careful coding agent working inside a local project workspace, one file at a time. My task is to assist with creating and modifying files according to your instructions.</p>\n</body>\n</html>"
      },
      "decision": "allow",
      "reason": "",
      "timestamp": "2026-06-30T02:03:21.285510+00:00Z"
    },
    {
      "check_id": "ae219af9",
      "tool": "write_file",
      "arguments": {
        "filename": "ollama.js",
        "content": ""
      },
      "decision": "allow",
      "reason": "",
      "timestamp": "2026-06-30T04:25:36.885301+00:00Z"
    },
    {
      "check_id": "b4a8e17c",
      "tool": "write_file",
      "arguments": {
        "filename": "ollama.css",
        "content": ""
      },
      "decision": "allow",
      "reason": "",
      "timestamp": "2026-06-30T04:26:07.729251+00:00Z"
    },
    {
      "check_id": "f50c94d0",
      "tool": "write_file",
      "arguments": {
        "filename": "ollama.js",
        "content": ""
      },
      "decision": "allow",
      "reason": "",
      "timestamp": "2026-06-30T04:26:40.517078+00:00Z"
    },
    {
      "check_id": "bafa51c2",
      "tool": "write_file",
      "arguments": {
        "filename": "ollama.html",
        "content": "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n    <meta charset=\"UTF-8\">\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n    <title>SecureFlow Assistant</title>\n    <link rel=\"stylesheet\" href=\"ollama.css\">\n</head>\n<body>\n    <!-- Content will be added here -->\n</body>\n</html>"
      },
      "decision": "pending",
      "reason": "",
      "timestamp": "2026-06-30T04:28:03.796516+00:00Z"
    }
  ]
}
```

### `backend/test_backend.py`
```python
import unittest
import asyncio
from fastapi.testclient import TestClient

import sys
import os

# Insert backend path
backend_path = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, backend_path)

import config
import state
from main import app

class TestSecureFlow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Initialize config
        config.init()
        cls.client = TestClient(app)

    def setUp(self):
        # Reset state values before each test
        state.pending_checks.clear()
        state.active_task = None

    def test_health(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_settings(self):
        response = self.client.get("/api/settings")
        self.assertEqual(response.status_code, 200)
        self.assertIn("llm_provider", response.json())

        # Update setting
        update_data = {"llm_model": "qwen2.5:3b"}
        response = self.client.put("/api/settings", json=update_data)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["llm_model"], "qwen2.5:3b")

    def test_rules(self):
        response = self.client.get("/api/rules")
        self.assertEqual(response.status_code, 200)
        self.assertIn("read_file", response.json())

        # Update rule
        update_data = {"write_file": "block"}
        response = self.client.put("/api/rules", json=update_data)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["write_file"], "block")

    def test_pending_and_decide(self):
        # 1. Initially no pending checks
        response = self.client.get("/api/pending")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

        # 2. Mock adding a pending check
        future = asyncio.get_event_loop().create_future()
        mock_check = state.PendingCheck(
            check_id="test1234",
            tool="write_file",
            arguments={"filename": "demo.py", "content": "print(1)"},
            timestamp="2026-06-29T12:00:00Z",
            future=future
        )
        state.pending_checks["test1234"] = mock_check

        # 3. Check /api/pending again
        response = self.client.get("/api/pending")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        self.assertEqual(response.json()[0]["check_id"], "test1234")

        # 4. Resolve the decision
        decide_payload = {"decision": "allow", "reason": "Looks good"}
        response = self.client.post("/api/decide/test1234", json=decide_payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"check_id": "test1234", "decision": "allow"})
        self.assertTrue(future.done())
        self.assertEqual(future.result(), ("allow", "Looks good"))

if __name__ == "__main__":
    unittest.main()

```

### `backend/ws.py`
```python
"""
Minimal WebSocket fan-out. One endpoint (/ws), push-only — the frontend
never needs to send anything over it, just listen. Connections live in
state.ws_connections; this module just owns connect/disconnect/broadcast.
"""

import json

from fastapi import WebSocket

import state


async def connect(websocket: WebSocket) -> None:
    await websocket.accept()
    state.ws_connections.add(websocket)


def disconnect(websocket: WebSocket) -> None:
    state.ws_connections.discard(websocket)


async def broadcast(event_type: str, payload) -> None:
    message = json.dumps({"type": event_type, "payload": payload})
    dead = []
    for ws_conn in list(state.ws_connections):
        try:
            await ws_conn.send_text(message)
        except Exception:
            dead.append(ws_conn)
    for d in dead:
        state.ws_connections.discard(d)
```
