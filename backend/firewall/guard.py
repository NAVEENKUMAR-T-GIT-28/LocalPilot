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