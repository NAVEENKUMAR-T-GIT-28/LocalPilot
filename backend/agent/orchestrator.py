"""
Compatibility wrapper for the v1 agent orchestrator.

The actual implementation has been moved to agent/multi_step.py.
Existing consumers (like routers/chat.py) continue to import from here.
"""

from agent.multi_step import _get_relevant_files, run_task

__all__ = ["_get_relevant_files", "run_task"]