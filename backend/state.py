"""
In-memory runtime state — the composition root for SecureFlow v2.

v1 had three bare module-level globals (pending_checks, active_task,
ws_connections). v2 organises state into five manager classes, each with
a single responsibility. The module-level names still exist as
**compatibility aliases** so every existing consumer (ws.py,
firewall/guard.py, routers/approvals.py, routers/chat.py) keeps working
without import changes until they are migrated individually.

Manager classes:
  - ConnectionManager:    owns WebSocket connections
  - ApprovalManager:      owns pending approval checks
  - TaskManager:          owns active agent tasks (per-conversation)
  - ConversationManager:  owns in-memory conversations
  - WorkspaceManager:     (thin wrapper, built in a later step)

Nothing here is persisted — it's gone on restart, which is fine: pending
approvals, running tasks, and conversations-in-progress are tied to a
live process.
"""

import asyncio
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional


# ── Existing dataclasses (unchanged) ────────────────────────────────────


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
    conversation_id: Optional[str] = None  # v2: link task to conversation

    def to_dict(self) -> dict:
        d = {
            "task_id": self.task_id,
            "user_request": self.user_request,
            "status": self.status,
        }
        if self.conversation_id:
            d["conversation_id"] = self.conversation_id
        return d


# ── New v2 dataclasses ──────────────────────────────────────────────────


def _now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@dataclass
class Message:
    """A single message within a conversation."""
    id: str
    role: str                # "user" | "assistant" | "system" | "tool"
    content: str
    timestamp: str
    tool_calls: list[dict] = field(default_factory=list)    # [{tool, arguments, check_id}]
    tool_results: list[dict] = field(default_factory=list)  # [{tool, result, decision}]
    status: str = "complete"  # "pending" | "streaming" | "complete" | "error"

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "role": self.role,
            "content": self.content,
            "timestamp": self.timestamp,
            "tool_calls": self.tool_calls,
            "tool_results": self.tool_results,
            "status": self.status,
        }


@dataclass
class Conversation:
    """An ordered sequence of messages, keyed by conversation_id."""
    id: str
    messages: list[Message] = field(default_factory=list)
    created_at: str = field(default_factory=_now)
    updated_at: str = field(default_factory=_now)
    workspace_dir: str = "workspace"
    current_task: Optional[str] = None          # task_id if a task is running
    metadata: dict = field(default_factory=dict) # extensible bag for future use

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "messages": [m.to_dict() for m in self.messages],
            "created_at": self.created_at,
            "updated_at": self.updated_at,
            "workspace_dir": self.workspace_dir,
            "current_task": self.current_task,
            "metadata": self.metadata,
        }

    def to_summary_dict(self) -> dict:
        """Lightweight representation for conversation list endpoints."""
        return {
            "id": self.id,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
            "message_count": len(self.messages),
            "last_message": self.messages[-1].content[:100] if self.messages else None,
        }


# ── Manager classes ─────────────────────────────────────────────────────


class ConnectionManager:
    """Owns WebSocket connections; connect/disconnect/broadcast."""

    def __init__(self) -> None:
        self.connections: set = set()
        self.locks: dict = {}

    def add(self, ws) -> None:
        self.connections.add(ws)
        self.locks[ws] = asyncio.Lock()

    def remove(self, ws) -> None:
        self.connections.discard(ws)
        self.locks.pop(ws, None)


class ApprovalManager:
    """Owns pending approval checks — same Future-based pattern as v1."""

    def __init__(self) -> None:
        self.pending_checks: dict[str, PendingCheck] = {}

    def get_pending_list(self) -> list[dict]:
        return [pc.to_public_dict() for pc in self.pending_checks.values()]


class TaskManager:
    """Owns active agent tasks, keyed by conversation_id.

    v1 had a single global active_task. v2 supports one task per
    conversation, allowing multiple conversations to run concurrently.
    The `active_task` property provides backward compatibility with code
    that expects a single TaskState or None.
    """

    def __init__(self) -> None:
        self._tasks: dict[str, TaskState] = {}  # conversation_id -> TaskState

    @property
    def active_task(self) -> Optional[TaskState]:
        """Backward-compatible: return the first running task, or None."""
        for t in self._tasks.values():
            if t.status == "running":
                return t
        return None

    @active_task.setter
    def active_task(self, value: Optional[TaskState]) -> None:
        """Backward-compatible setter used by existing routers/chat.py."""
        if value is None:
            # Clear all tasks (legacy behavior)
            self._tasks.clear()
        else:
            cid = value.conversation_id or "__legacy__"
            value.conversation_id = cid
            self._tasks[cid] = value

    def get_task(self, conversation_id: str) -> Optional[TaskState]:
        return self._tasks.get(conversation_id)

    def set_task(self, conversation_id: str, task: TaskState) -> None:
        task.conversation_id = conversation_id
        self._tasks[conversation_id] = task

    def remove_task(self, conversation_id: str) -> None:
        self._tasks.pop(conversation_id, None)

    def has_running_task(self, conversation_id: str) -> bool:
        t = self._tasks.get(conversation_id)
        return t is not None and t.status == "running"


class ConversationManager:
    """In-memory conversation store.

    Conversations are NOT persisted to disk in this version. This is a
    known gap, documented explicitly — not a silent omission.
    Persistence is a future enhancement.
    """

    def __init__(self) -> None:
        self._conversations: dict[str, Conversation] = {}

    def create(self, workspace_dir: str = "workspace") -> Conversation:
        cid = uuid.uuid4().hex[:12]
        conv = Conversation(id=cid, workspace_dir=workspace_dir)
        self._conversations[cid] = conv
        return conv

    def get(self, conversation_id: str) -> Optional[Conversation]:
        return self._conversations.get(conversation_id)

    def get_or_create(self, conversation_id: Optional[str] = None,
                      workspace_dir: str = "workspace") -> Conversation:
        if conversation_id and conversation_id in self._conversations:
            return self._conversations[conversation_id]
        return self.create(workspace_dir)

    def delete(self, conversation_id: str) -> bool:
        return self._conversations.pop(conversation_id, None) is not None

    def list_all(self) -> list[dict]:
        return [c.to_summary_dict() for c in self._conversations.values()]

    def append_message(self, conversation_id: str, message: Message) -> None:
        conv = self._conversations.get(conversation_id)
        if conv is not None:
            conv.messages.append(message)


class WorkspaceManager:
    """Thin wrapper around workspace operations — built out in Step 4.

    For now this is a placeholder that records the workspace_dir setting.
    Actual filesystem operations still go through agent/workspace.py.
    """

    def __init__(self, workspace_dir: str = "workspace") -> None:
        self.workspace_dir = workspace_dir


# ── Singleton instances ─────────────────────────────────────────────────

connection_manager = ConnectionManager()
approval_manager = ApprovalManager()
task_manager = TaskManager()
conversation_manager = ConversationManager()
workspace_manager = WorkspaceManager()


# ── Compatibility aliases (DO NOT REMOVE until all consumers migrated) ──
# These let existing code like `state.pending_checks[cid] = ...` and
# `state.ws_connections.add(ws)` keep working unchanged.

pending_checks = approval_manager.pending_checks
ws_connections = connection_manager.connections


# For `active_task`, existing code does both reads (state.active_task)
# and writes (state.active_task = TaskState(...)). A simple alias can't
# intercept attribute assignment on the module, so we keep it as a
# module-level variable. The TaskManager.active_task property is the
# canonical accessor for new code; old code continues setting
# state.active_task directly and the module-level variable is used.
active_task: Optional[TaskState] = None


def get_pending_list() -> list[dict]:
    """Backward-compatible function — delegates to ApprovalManager."""
    return approval_manager.get_pending_list()