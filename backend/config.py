"""
Config — the single source of truth for everything persisted to disk.

storage/data.json holds settings, tool rules, and the audit log. Every
mutation here writes the whole file back to disk immediately. This is a
local, single-user app with a tiny amount of state, so there's no need for
anything fancier than "read it all in, write it all out."

Nothing outside this module should touch storage/data.json directly.
"""

import json
import threading
from pathlib import Path
from typing import Any

DATA_PATH = Path(__file__).parent / "storage" / "data.json"

_lock = threading.Lock()
_data: dict[str, Any] = {}


def _load() -> dict:
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _save() -> None:
    with open(DATA_PATH, "w", encoding="utf-8") as f:
        json.dump(_data, f, indent=2)


def init() -> None:
    """Load data.json into memory. Call once at startup."""
    global _data
    with _lock:
        _data = _load()


# ── Settings ──────────────────────────────────────────────────────────────

def get_settings() -> dict:
    with _lock:
        return dict(_data["settings"])


def update_settings(partial: dict) -> dict:
    """Merge partial into current settings, persist, return the new full settings."""
    with _lock:
        _data["settings"].update(partial)
        _save()
        return dict(_data["settings"])


# ── Rules ─────────────────────────────────────────────────────────────────

def get_rules() -> dict:
    with _lock:
        return dict(_data["rules"])


def get_rule(tool: str) -> str:
    with _lock:
        return _data["rules"].get(tool, "allow")


def update_rules(partial: dict) -> dict:
    with _lock:
        _data["rules"].update(partial)
        _save()
        return dict(_data["rules"])


# ── Audit log ─────────────────────────────────────────────────────────────

def get_audit_log() -> list:
    with _lock:
        return list(_data["audit_log"])


def append_audit(entry: dict) -> None:
    with _lock:
        _data["audit_log"].append(entry)
        _save()


def update_audit(check_id: str, decision: str, reason: str = "") -> None:
    """Find the most recent 'pending' entry for check_id and resolve it."""
    with _lock:
        for rec in reversed(_data["audit_log"]):
            if rec["check_id"] == check_id and rec["decision"] == "pending":
                rec["decision"] = decision
                rec["reason"] = reason
                break
        _save()


def clear_audit() -> None:
    with _lock:
        _data["audit_log"] = []
        _save()