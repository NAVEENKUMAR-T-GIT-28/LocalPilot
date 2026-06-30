"""
Context — builds PlannerContext from conversation + workspace state.

This module is responsible for gathering everything the planner needs
to make a decision, and packaging it into a single PlannerContext
object. It keeps planner.py free of prompt-building and data-gathering
logic.

Workspace summary and relevant files are placeholders in Step 2. They
will be wired to the real WorkspaceManager in Step 4.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

import config
from conversation import history, memory
from state import Conversation


@dataclass
class PlannerContext:
    """Everything the planner needs to make a decision.

    Assembled by build_context() — the planner receives this as its
    sole input and never reaches outside it.
    """
    # The user's latest message
    user_message: str

    # Conversation history formatted for the LLM
    prompt_messages: list[dict] = field(default_factory=list)

    # Workspace file tree (list of relative paths)
    workspace_tree: list[str] = field(default_factory=list)

    # Contents of files judged relevant to the current message
    relevant_files: dict[str, str] = field(default_factory=dict)

    # System prompt from settings
    system_prompt: str = ""

    # Conversation ID for traceability
    conversation_id: str = ""


def build_context(
    conversation: Conversation,
    user_message: str,
    workspace_tree: Optional[list[str]] = None,
    relevant_files: Optional[dict[str, str]] = None,
) -> PlannerContext:
    """Build a PlannerContext from the current conversation state.

    Parameters
    ----------
    conversation : Conversation
        The active conversation (with history).
    user_message : str
        The user's latest message (already appended to conversation).
    workspace_tree : list[str] | None
        File tree from the workspace. Placeholder: pass None and an
        empty list is used. Will be wired to WorkspaceManager in Step 4.
    relevant_files : dict[str, str] | None
        Filename → content mapping of relevant files. Placeholder: pass
        None and an empty dict is used.

    Returns
    -------
    PlannerContext
        Ready to pass into planner.plan_next_action().
    """
    settings = config.get_settings()

    # Trim history to a manageable window
    trimmed = memory.trim_messages(conversation.messages)

    # Format for the LLM
    prompt_msgs = history.format_messages_for_prompt(trimmed)

    return PlannerContext(
        user_message=user_message,
        prompt_messages=prompt_msgs,
        workspace_tree=workspace_tree or [],
        relevant_files=relevant_files or {},
        system_prompt=settings.get("system_prompt", ""),
        conversation_id=conversation.id,
    )
