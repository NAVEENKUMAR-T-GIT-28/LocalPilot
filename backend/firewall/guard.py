"""
SecureFlow's legacy approval gate (v1 compatibility wrapper).

This module is retained so that existing routers and websocket code
don't break. It delegates all real approval and audit logic to the
new Firewall module.
"""

from dataclasses import dataclass

import firewall
from firewall import approval, audit
import state
import ws


@dataclass
class Decision:
    allowed: bool
    reason: str = ""


async def require_approval(tool: str, arguments: dict) -> Decision:
    """
    Legacy entry point. Uses the new firewall.check() and manages
    the legacy state.pending_checks for WebSocket broadcasting.
    """
    result = firewall.check(tool, arguments)

    if not result.requires_approval:
        return Decision(allowed=result.allowed, reason=result.reason or "")

    # Result requires human approval.
    # Get the underlying ApprovalRequest created by check().
    req = approval.get(result.approval_id)
    if not req:
        # Fallback if somehow missing
        return Decision(allowed=False, reason="Approval request not found")

    # Add to legacy state.pending_checks for UI broadcasting
    pending = state.PendingCheck(
        check_id=req.approval_id,
        tool=tool,
        arguments=arguments,
        timestamp=req.created_at,
        future=req.future,
    )
    state.pending_checks[req.approval_id] = pending
    # Legacy frontend compatibility
    await ws.broadcast_event("pending_updated", state.get_pending_list())
    
    # Modern frontend event
    await ws.broadcast_event("approval_created", {
        "check_id": req.approval_id,
        "tool": tool,
        "arguments": arguments,
    })

    # Wait for the future to resolve
    decision_str, reason = await firewall.wait_for_approval(req.approval_id)

    # Legacy: audit update and pop from state (approval.resolve handles its own popping)
    audit.update_check(req.approval_id, decision_str, reason)
    state.pending_checks.pop(req.approval_id, None)
    await ws.broadcast_event("pending_updated", state.get_pending_list())
    
    await ws.broadcast_event("approval_resolved", {
        "check_id": req.approval_id,
        "decision": decision_str,
        "reason": reason,
    })

    return Decision(allowed=(decision_str == "allow"), reason=reason)


def resolve_pending(check_id: str, decision: str, reason: str = "") -> bool:
    """Called by the /api/decide/{check_id} HTTP handler."""
    # 1. Resolve in the new system (which also sets the future)
    resolved_in_new = approval.resolve(check_id, decision, reason)
    
    # 2. Keep the legacy state consistent (if someone injected a mock here directly)
    pending = state.pending_checks.get(check_id)
    if pending:
        if not pending.future.done():
            pending.future.set_result((decision, reason))
        state.pending_checks.pop(check_id, None)
        return True
        
    return resolved_in_new