# SecureFlow SYSTEM DESIGN (v2)

## 1. Modules and Responsibilities

- **`conversation/`**: Owns the conversation loop and context.
  - `chat_manager.py`: Orchestrates a single conversation turn (User message -> Planner -> Executor -> Broadcast).
  - `planner.py`: Assembles context and calls the LLM, returning a structured `PlannerDecision`.
  - `history.py` / `memory.py`: Manage in-memory conversation storage and context window trimming.

- **`agent/`**: Executes decisions safely.
  - `executor.py`: Translates a `PlannerDecision` into a concrete `Tool` execution.
  - `tools.py`: Tool registry (Read, Write, Delete, Search, Chat, Multi-Step).
  - `multi_step.py`: The legacy orchestrator loop, now encapsulated as a specific tool for complex multi-file tasks.

- **`firewall/`**: Security and approvals.
  - `approval.py`: Manages asynchronous Futures for pending checks.
  - `audit.py`: Append-only structured log of all dangerous actions.
  - `rules.py`: Determines if a tool requires approval (`allow`, `block`, `pending`).
  - `guard.py`: Compatibility wrapper for legacy code.

- **`workspace/`**: Sandboxed filesystem access.
  - `filesystem.py`: Primitive read/write/delete ops ensuring paths cannot escape the sandbox root.
  - `search.py`: In-memory indexed search engine.

- **`llm/`**: LLM integrations.
  - `provider.py`: Abstract Base Class for LLM capabilities.
  - `registry.py`: Dynamic provider loader (`from_settings()`).

## 2. Execution Pipeline

1. **User Message**: Client sends `POST /api/chat/message`.
2. **Conversation**: `chat_manager` appends message to history.
3. **Planner**: Decides the next action (e.g. `write_file`).
4. **Executor**: Invokes the appropriate tool from `TOOL_REGISTRY`.
5. **Firewall**: Tool asks Firewall for permission. If `pending`, it pauses via an `asyncio.Future`.
6. **Frontend Approval**: Client resolves approval via `POST /api/decide/{id}`.
7. **Workspace**: Tool modifies filesystem (if allowed).
8. **Audit**: Firewall logs the interaction.
9. **WebSocket**: Real-time structured events are emitted (`approval_created`, `workspace_updated`, etc.).

## 3. WebSocket Event Flow
All events use the structured format:
```json
{
  "type": "event_type",
  "timestamp": "ISO-8601",
  "payload": { ... }
}
```
**Types include**: `task_started`, `planner_decision`, `tool_started`, `tool_finished`, `approval_created`, `approval_resolved`, `workspace_updated`, etc.
Legacy events (`step`, `files_updated`, `task_status`, `pending_updated`) remain supported and are broadcast inside the same structured envelope for backward compatibility.
