"""
Firewall approval workflow.

Responsible for creating, storing, resolving, and rejecting human-in-the-loop
approvals. Completely decoupled from UI, routers, or websockets.
"""

import asyncio
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional


def _now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@dataclass
class ApprovalRequest:
    approval_id: str
    tool: str
    arguments: dict
    status: str  # "pending", "resolved", "rejected"
    created_at: str = field(default_factory=_now)
    conversation_id: Optional[str] = None
    message_id: Optional[str] = None
    reason: str = ""
    resolved_at: Optional[str] = None
    decision: Optional[str] = None
    reviewer: Optional[str] = None
    future: Optional[asyncio.Future] = None

    def to_public_dict(self) -> dict:
        """Shape returned to the frontend. (Maps approval_id to check_id for UI compat)."""
        return {
            "check_id": self.approval_id,
            "tool": self.tool,
            "arguments": self.arguments,
            "timestamp": self.created_at,
        }


# In-memory store for pending approvals.
_pending_approvals: dict[str, ApprovalRequest] = {}


def create_approval(
    tool: str,
    arguments: dict,
    conversation_id: Optional[str] = None,
    message_id: Optional[str] = None,
) -> ApprovalRequest:
    """Creates a new pending approval and returns it."""
    app_id = uuid.uuid4().hex[:8]
    loop = asyncio.get_event_loop()
    
    req = ApprovalRequest(
        approval_id=app_id,
        tool=tool,
        arguments=arguments,
        status="pending",
        conversation_id=conversation_id,
        message_id=message_id,
        future=loop.create_future(),
    )
    _pending_approvals[app_id] = req
    return req


def get(approval_id: str) -> Optional[ApprovalRequest]:
    """Retrieve an approval request by ID."""
    return _pending_approvals.get(approval_id)


def list_pending() -> list[dict]:
    """List all pending approvals in public dict format."""
    return [req.to_public_dict() for req in _pending_approvals.values()]


def resolve(
    approval_id: str,
    decision: str,
    reason: str = "",
    reviewer: Optional[str] = None
) -> bool:
    """Resolves a pending approval with 'allow' or 'block'."""
    req = _pending_approvals.get(approval_id)
    if not req:
        return False
        
    req.status = "resolved"
    req.decision = decision
    req.reason = reason
    req.reviewer = reviewer
    req.resolved_at = _now()
    
    if req.future and not req.future.done():
        req.future.set_result((decision, reason))
        
    # Once resolved, we can pop it from pending to keep the list clean.
    # A real system might keep it around, but we only list pending ones anyway.
    _pending_approvals.pop(approval_id, None)
    return True


def reject(approval_id: str, reason: str = "", reviewer: Optional[str] = None) -> bool:
    """Helper to specifically reject an approval."""
    return resolve(approval_id, decision="block", reason=reason, reviewer=reviewer)


def remove(approval_id: str) -> None:
    """Remove an approval without resolving it."""
    _pending_approvals.pop(approval_id, None)
