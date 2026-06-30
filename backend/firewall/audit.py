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