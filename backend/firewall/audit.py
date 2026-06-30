"""
Audit logging for firewall decisions.

Responsible for recording all operations that pass through the firewall.
Independent from the approval storage.
"""

from datetime import datetime, timezone
from typing import Optional

import config


def _now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def log_check(
    check_id: str,
    tool: str,
    arguments: dict,
    decision: str,
    reason: str = "",
    conversation_id: Optional[str] = None,
    message_id: Optional[str] = None,
    duration_ms: Optional[int] = None,
    status: Optional[str] = None,
) -> None:
    """Append a new audit event. Legacy callers use this with fewer args."""
    config.append_audit({
        "check_id": check_id,
        "tool": tool,
        "arguments": arguments,
        "decision": decision,
        "reason": reason,
        "timestamp": _now(),
        "conversation_id": conversation_id,
        "message_id": message_id,
        "duration_ms": duration_ms,
        "status": status,
    })


def update_check(check_id: str, decision: str, reason: str = "") -> None:
    """Update a pending check when it is resolved."""
    config.update_audit(check_id, decision, reason)


def get_log() -> list:
    """Retrieve the entire audit log."""
    return config.get_audit_log()


def clear_log() -> None:
    """Clear the entire audit log."""
    config.clear_audit()