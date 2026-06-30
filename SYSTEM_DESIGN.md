# SecureFlow — System Design

Status: design spec, pre-implementation. This document is detailed enough
that a coding agent (or a human) can implement the project from it without
further architectural decisions. Anything not specified here should default
to "the simplest possible option" rather than be expanded in scope.

---

## 1. Goals and non-goals

**Goals**
- One local backend process (FastAPI), one local frontend process (React).
- A single coding agent that modifies a local workspace **one file per
  step**, always reading relevant existing files first.
- Every file-changing action passes through a human-in-the-loop approval
  gate ("SecureFlow") with three possible rules per tool: `allow`, `block`,
  `pending`.
- All configuration (LLM provider/model, agent system prompt, workspace
  path, tool rules) is done from the frontend at runtime. No code edits, no
  env files, no restarts required to change behavior.
- Persistent state (settings, rules, audit log) lives in one JSON file.
  No database.

**Non-goals (explicitly out of scope for v1)**
- Multiple agents, agent-to-agent messaging, task graphs/DAGs.
- Parallel file edits or multi-file-per-step generation.
- Authentication / multi-user support.
- Cloud LLM providers wired up (the abstraction exists; only Ollama is
  implemented).
- Arbitrary shell command execution by the agent.
- Production concerns: HTTPS, retries/queues, horizontal scaling.

---

## 2. High-level architecture

```
React Frontend  <---- HTTP (REST) ---->  FastAPI Backend
       ^                                        |
       |<------------ WebSocket ----------------|
                 (server -> client push:
                  agent step events,
                  pending-approval changes,
                  file tree changes)

FastAPI Backend
  ├── routers/        thin HTTP handlers, no business logic
  ├── agent/          orchestrator: the one-file-at-a-time loop
  ├── llm/            provider abstraction (Ollama in v1)
  ├── firewall/       rules + audit log + approval gate (require_approval)
  ├── state.py        in-memory singletons (current run, pending checks)
  ├── config.py       load/save settings to storage/data.json
  └── storage/data.json   persisted: settings, rules, audit_log
```

There is **no separate gateway process**. In the original prototype, the
"agent" and "gateway" were two processes talking over HTTP because it was
demonstrating the pattern. In this version they're both inside one FastAPI
app — the approval gate is an async function call (`require_approval`)
that the orchestrator awaits, which internally suspends until a human
decides (via WebSocket push + a `Future`/event, not HTTP polling).

---

## 3. Data models

All persisted in `backend/storage/data.json`. Loaded into memory at
startup; every mutation is written back to disk immediately (synchronous,
since this is a single-user local app and volumes are tiny).

```jsonc
// storage/data.json shape
{
  "settings": {
    "llm_provider": "ollama",
    "llm_model": "qwen2.5:7b",
    "ollama_url": "http://localhost:11434",
    "workspace_dir": "workspace",          // relative to backend/
    "system_prompt": "You are SecureFlow Assistant...",
    "max_steps_per_task": 25               // safety cap on the agent loop
  },
  "rules": {
    "read_file":   "allow",
    "write_file":  "pending",
    "delete_file": "pending",
    "list_files":  "allow"
  },
  "audit_log": [
    {
      "id": "a1b2c3d4",
      "tool": "write_file",
      "arguments": { "filename": "app.py", "content": "..." },
      "decision": "allow",          // allow | block | pending (transient)
      "reason": "",
      "timestamp": "2026-06-29T10:00:00Z"
    }
  ]
}
```

### In-memory only (`state.py`, not persisted)

```python
pending_checks: dict[str, PendingCheck]   # check_id -> details + asyncio.Future
active_task: TaskState | None             # current agent run, if any
ws_connections: set[WebSocket]
```

```python
class PendingCheck:
    check_id: str
    tool: str
    arguments: dict
    timestamp: str
    future: asyncio.Future   # resolved by POST /api/decide/{id}

class TaskState:
    task_id: str
    user_request: str
    status: str          # "running" | "done" | "stopped" | "error"
    steps: list[StepRecord]   # for chat history / replay

class StepRecord:
    step_number: int
    thought: str          # short rationale from the "what's next" call
    filename: str
    action: str           # "create" | "modify" | "delete"
    check_id: str | None
    decision: str | None  # final decision once resolved
```

---

## 4. The agent loop (one file at a time)

This is the core logic. Lives in `backend/agent/orchestrator.py` as a single
async function — no framework, no graph, just a loop.

```python
async def run_task(user_request: str) -> AsyncIterator[StepRecord]:
    task = TaskState(user_request=user_request, status="running")
    for step_number in range(1, settings.max_steps_per_task + 1):

        # 1. Build context: workspace file tree + contents of files the
        #    agent has already touched this task (not the whole workspace
        #    blindly — keep the prompt small).
        tree = workspace.list_tree()
        touched_contents = {f: workspace.read(f) for f in task.touched_files}

        # 2. Ask the LLM: "what is the single next file to create or
        #    modify, or are we done?" This is a SEPARATE, small call from
        #    generation, so the model structurally cannot propose multiple
        #    files in one step. Expected JSON response:
        #    { "done": false, "filename": "app.py", "action": "create",
        #      "reason": "short one-line rationale" }
        plan = await llm.plan_next_file(user_request, tree, touched_contents)

        if plan.done:
            task.status = "done"
            yield final_step_record(...)
            break

        # 3. Ask the LLM to generate ONLY that file's full content,
        #    given the same context plus the plan's reasoning.
        content = await llm.generate_file(user_request, plan, touched_contents)

        # 4. Submit to the firewall. This call blocks (async-awaits) until
        #    a decision exists — immediately for allow/block, or until a
        #    human resolves it for pending.
        tool_name = "delete_file" if plan.action == "delete" else "write_file"
        decision = await firewall.require_approval(
            tool_name, {"filename": plan.filename, "content": content}
        )

        # 5. Act on the decision.
        if decision.allowed:
            if plan.action == "delete":
                workspace.delete(plan.filename)
            else:
                workspace.write(plan.filename, content)
            task.touched_files.add(plan.filename)
        # else: skip the write, log it, continue the loop regardless —
        # a single rejected file should not kill the whole task; the
        # agent re-plans next iteration with the rejection visible in
        # touched_contents/history.

        yield step_record_for(step_number, plan, decision)

    task.status = "done" if task.status == "running" else task.status
```

Key properties this preserves:
- **Structurally single-file**: `plan_next_file` and `generate_file` are
  separate LLM calls with separate, narrow JSON schemas. There is no code
  path where one LLM response produces more than one file write.
- **Context discipline**: the agent reads the file tree every step (cheap)
  but only re-reads full contents of files it has already touched in this
  task, not the entire workspace — keeps prompts bounded as projects grow.
- **Approval is the only gate to disk**: `workspace.write` /
  `workspace.delete` are only ever called after `require_approval` returns
  `allowed`. There is no other code path that touches the workspace
  filesystem on the agent's behalf.
- **A rejection doesn't crash the task**: it's logged, the loop continues,
  and the model sees the rejection in its next context.
- **`max_steps_per_task`** is a hard cap (configurable in Settings) so a
  confused model can't loop forever.

---

## 5. SecureFlow firewall (the approval gate)

`backend/firewall/guard.py`

```python
async def require_approval(tool: str, arguments: dict) -> Decision:
    rule = rules.get(tool, "allow")
    check_id = uuid4().hex[:8]

    if rule == "allow":
        audit.log(check_id, tool, arguments, "allow")
        return Decision(allowed=True)

    if rule == "block":
        audit.log(check_id, tool, arguments, "block", reason=f"{tool} is blocked by rule")
        return Decision(allowed=False, reason="blocked by rule")

    # rule == "pending"
    future = asyncio.get_event_loop().create_future()
    state.pending_checks[check_id] = PendingCheck(check_id, tool, arguments, future=future)
    audit.log(check_id, tool, arguments, "pending")
    await ws.broadcast("pending_updated", get_pending_list())

    decision_str, reason = await future   # resolved by /api/decide/{check_id}
    audit.update(check_id, decision_str, reason)
    await ws.broadcast("pending_updated", get_pending_list())
    return Decision(allowed=decision_str == "allow", reason=reason)
```

No HTTP hop, no polling — `require_approval` is just an `await` on a Future
that the `/api/decide/{check_id}` HTTP handler resolves. This removes the
10-second poll loop from the original prototype entirely; the frontend
finds out about new pending checks instantly via WebSocket, and the backend
finds out about decisions instantly via the awaited Future.

There is no timeout in v1 (the original `POLL_TIMEOUT` doesn't apply, since
we're not polling) — a pending check waits indefinitely for a human. This
is acceptable for a local, single-user tool; if desired later, a timeout
can be added by wrapping the `await future` in `asyncio.wait_for`.

---

## 6. LLM provider abstraction

`backend/llm/base.py`

```python
class LLMProvider(ABC):
    @abstractmethod
    async def chat(self, messages: list[dict], json_schema: dict | None = None) -> str:
        """Single turn completion. If json_schema given, provider should
        constrain/validate output to match it (Ollama: use format=json and
        prompt-level schema instructions)."""

    @abstractmethod
    async def list_models(self) -> list[str]:
        """For populating the model dropdown in Settings."""
```

`backend/llm/ollama_provider.py` implements this against Ollama's REST API
(`POST /api/chat`, `GET /api/tags`), using the `ollama_url` from settings
(not hardcoded).

`backend/llm/registry.py`:
```python
PROVIDERS = {"ollama": OllamaProvider}

def get_provider() -> LLMProvider:
    cls = PROVIDERS[settings.llm_provider]
    return cls(base_url=settings.ollama_url, model=settings.llm_model)
```

Adding Anthropic/OpenAI/Gemini later = one new file + one registry entry.
`agent/orchestrator.py` only ever calls `get_provider().chat(...)` — it
never imports a specific provider.

---

## 7. Workspace access

`backend/agent/workspace.py` — all paths are resolved against
`settings.workspace_dir` and validated to stay inside it (reject `..`
traversal). Functions: `list_tree()`, `read(filename)`, `write(filename,
content)`, `delete(filename)`. This is the only module allowed to touch the
filesystem outside of `storage/data.json`.

---

## 8. API contract (REST)

All under `/api`. JSON in/out.

| Method | Path | Body | Response | Purpose |
|--------|------|------|----------|---------|
| POST | `/chat/task` | `{ "request": str }` | `{ "task_id": str }` | Start an agent task. Steps stream over WebSocket, not in this response. |
| POST | `/chat/stop/{task_id}` | — | `{ "status": "stopped" }` | Cancel a running task. |
| GET | `/pending` | — | `[ PendingCheck ]` | List currently pending approvals. |
| POST | `/decide/{check_id}` | `{ "decision": "allow"|"block", "reason": str? }` | `{ "check_id", "decision" }` | Resolve a pending approval. |
| GET | `/files` | — | `{ "tree": [...] }` | Workspace file tree. |
| GET | `/files/content?path=...` | — | `{ "path", "content" }` | Read one file's content. |
| GET | `/settings` | — | `Settings` | Current settings. |
| PUT | `/settings` | `Settings` (partial) | `Settings` | Update settings; persists immediately. |
| GET | `/settings/models` | — | `{ "models": [str] }` | Live model list from Ollama (`ollama_url` from current settings). |
| GET | `/rules` | — | `{ tool: decision }` | Current tool rules. |
| PUT | `/rules` | `{ tool: decision }` | `{ tool: decision }` | Update rules; persists immediately. |
| GET | `/logs` | — | `[ AuditEntry ]` | Full audit trail, oldest first. |
| DELETE | `/logs` | — | `{ "cleared": true }` | Clear audit trail (explicit user action only). |

### WebSocket — `/ws`

Server → client events (JSON: `{ "type": str, "payload": ... }`):

- `step` — a `StepRecord` as the agent produces it (for live chat updates).
- `pending_updated` — full current pending-checks list, whenever it changes.
- `files_updated` — emitted after any successful write/delete, payload is
  the new file tree (frontend re-fetches content for the open file if it
  was the one changed).
- `task_status` — `{ task_id, status }` when a task finishes/stops/errors.

No client → server messages are required; the WebSocket is push-only. All
client actions (starting a task, deciding an approval) go through REST.

---

## 9. Frontend structure

Single-page app, tab-based layout (`App.jsx` holds tab state, no router
needed at this size).

| Tab | Component | Talks to |
|-----|-----------|----------|
| Chat | `ChatPanel.jsx` | `POST /chat/task`, WS `step`/`task_status` |
| Files | `FileExplorer.jsx` + `CodeViewer.jsx` | `GET /files`, `GET /files/content`, WS `files_updated` |
| Approvals | `ApprovalCenter.jsx` | `GET /pending`, `POST /decide/{id}`, WS `pending_updated` |
| Settings | `SettingsPanel.jsx` | `GET/PUT /settings`, `GET /settings/models` |
| Permissions | `ToolPermissions.jsx` | `GET/PUT /rules` |
| Logs | `AuditLog.jsx` | `GET /logs`, `DELETE /logs` |

`frontend/src/api/client.js` centralizes `fetch` calls and the single
WebSocket connection (opened once, dispatched to whichever
tab/component is listening via a small event emitter or React context —
no Redux needed at this size).

---

## 10. File layout (target)

```
secureflow/
├── README.md
├── SYSTEM_DESIGN.md
├── backend/
│   ├── main.py                 # FastAPI app, CORS, router mounts, WS route
│   ├── config.py                # load/save settings <-> storage/data.json
│   ├── state.py                 # in-memory singletons described in §3
│   ├── requirements.txt
│   ├── llm/
│   │   ├── base.py
│   │   ├── ollama_provider.py
│   │   └── registry.py
│   ├── agent/
│   │   ├── orchestrator.py
│   │   ├── prompts.py
│   │   └── workspace.py
│   ├── firewall/
│   │   ├── guard.py
│   │   ├── rules.py
│   │   └── audit.py
│   ├── routers/
│   │   ├── chat.py
│   │   ├── approvals.py
│   │   ├── files.py
│   │   ├── settings.py
│   │   ├── rules.py
│   │   └── logs.py
│   ├── ws.py
│   ├── storage/
│   │   └── data.json
│   └── workspace/               # default sandbox, gitignored
└── frontend/
    ├── package.json
    └── src/
        ├── App.jsx
        ├── api/
        │   └── client.js
        ├── pages/
        │   ├── ChatPanel.jsx
        │   ├── FileExplorer.jsx
        │   ├── CodeViewer.jsx
        │   ├── ApprovalCenter.jsx
        │   ├── SettingsPanel.jsx
        │   ├── ToolPermissions.jsx
        │   └── AuditLog.jsx
        └── components/
            └── ...shared UI bits
```

---

## 11. Build order (recommended for an implementing agent)

1. `firewall/rules.py`, `firewall/audit.py`, `config.py` — data layer first.
2. `firewall/guard.py` — approval gate, unit-testable without any LLM.
3. `llm/base.py`, `llm/ollama_provider.py`, `llm/registry.py`.
4. `agent/workspace.py`, `agent/prompts.py`, `agent/orchestrator.py`.
5. `routers/*`, `ws.py`, `main.py` — wire it all to HTTP/WS.
6. Frontend `api/client.js`, then pages in this order: Settings →
   Permissions (so you can configure before testing) → Chat → Approvals →
   Files → Logs.

This order lets each layer be sanity-checked (e.g. via curl) before the
next is built on top of it.