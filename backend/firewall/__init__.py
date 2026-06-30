"""
Firewall module.

The central gateway for all protected workspace operations.
Tools must use `check()` before performing destructive actions.
"""

from dataclasses import dataclass
from typing import Optional

from firewall import approval, audit, rules


@dataclass
class FirewallResult:
    allowed: bool
    requires_approval: bool
    approval_id: Optional[str]
    reason: Optional[str]


def check(
    tool: str,
    arguments: dict,
    conversation_id: Optional[str] = None,
    message_id: Optional[str] = None,
) -> FirewallResult:
    """
    Check if a tool execution is allowed.
    
    If requires_approval is True, the tool must pause and await human decision.
    """
    rule = rules.get_rule(tool)
    
    if rule == "allow":
        audit.log_check(
            check_id="auto-allow",  # no approval id needed
            tool=tool,
            arguments=arguments,
            decision="allow",
            conversation_id=conversation_id,
            message_id=message_id,
        )
        return FirewallResult(allowed=True, requires_approval=False, approval_id=None, reason=None)
        
    if rule == "block":
        reason = f"{tool} is blocked by current tool rules"
        audit.log_check(
            check_id="auto-block",
            tool=tool,
            arguments=arguments,
            decision="block",
            reason=reason,
            conversation_id=conversation_id,
            message_id=message_id,
        )
        return FirewallResult(allowed=False, requires_approval=False, approval_id=None, reason=reason)
        
    # rule == "pending" -> Requires human approval
    req = approval.create_approval(
        tool=tool,
        arguments=arguments,
        conversation_id=conversation_id,
        message_id=message_id,
    )
    
    audit.log_check(
        check_id=req.approval_id,
        tool=tool,
        arguments=arguments,
        decision="pending",
        conversation_id=conversation_id,
        message_id=message_id,
    )
    
    return FirewallResult(
        allowed=False,
        requires_approval=True,
        approval_id=req.approval_id,
        reason="Requires human approval",
    )


async def wait_for_approval(approval_id: str) -> tuple[str, str]:
    """
    Wait for a human to resolve the pending approval.
    Returns (decision, reason) where decision is 'allow' or 'block'.
    """
    req = approval.get(approval_id)
    if not req or not req.future:
        raise ValueError(f"Invalid approval ID or future missing: {approval_id}")
    return await req.future
