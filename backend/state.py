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