"""
Chat Manager — owns the conversation loop.

Orchestrates a single conversation turn:
  1. Receive user message
  2. Append to conversation history
  3. Build planner context
  4. Invoke planner
  5. Return PlannerDecision

Tool execution is NOT done here — that belongs to Step 3 (executor).
This module establishes the loop shape; the executor will be plugged in
later. For now, chat/done decisions produce an assistant message
directly, and tool decisions return the PlannerDecision without acting
on it.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

import state
import ws
from conversation import context
from conversation.planner import PlannerDecision, plan_next_action
from state import Conversation, Message

logger = logging.getLogger(__name__)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _make_message(role: str, content: str, **kwargs) -> Message:
    """Create a Message with a fresh ID and timestamp."""
    return Message(
        id=uuid.uuid4().hex[:12],
        role=role,
        content=content,
        timestamp=_now(),
        **kwargs,
    )


async def handle_message(
    conversation_id: Optional[str],
    user_content: str,
    workspace_tree: Optional[list[str]] = None,
    relevant_files: Optional[dict[str, str]] = None,
) -> tuple[Conversation, PlannerDecision]:
    """Handle a single user message in the conversation-first flow.

    Parameters
    ----------
    conversation_id : str | None
        Existing conversation ID, or None to create a new one.
    user_content : str
        The user's message text.
    workspace_tree : list[str] | None
        Workspace file listing. Placeholder until Step 4.
    relevant_files : dict[str, str] | None
        Relevant file contents. Placeholder until Step 4.

    Returns
    -------
    tuple[Conversation, PlannerDecision]
        The conversation (with user message appended, and assistant
        message appended if the planner chose chat/done), plus the
        planner's decision.

    This method does NOT execute tool actions. It returns the decision
    so the caller (or a future executor) can act on it.
    """
    # Get or create conversation
    conv = state.conversation_manager.get_or_create(conversation_id)
    conv.updated_at = _now()

    logger.info(
        "ChatManager: handling message in conversation %s",
        conv.id,
    )

    # Append user message
    user_msg = _make_message("user", user_content)
    state.conversation_manager.append_message(conv.id, user_msg)

    # Build planner context
    ctx = context.build_context(
        conversation=conv,
        user_message=user_content,
        workspace_tree=workspace_tree,
        relevant_files=relevant_files,
    )

    # Call planner
    try:
        decision = await plan_next_action(ctx)
    except Exception as exc:
        if "ConnectError" in type(exc).__name__:
            logger.error("ChatManager: planner failed for conversation %s: %s", conv.id, exc)
        else:
            logger.error(
                "ChatManager: planner failed for conversation %s: %s",
                conv.id, exc, exc_info=True,
            )
        # On planner failure, return an error decision so the caller
        # can handle it gracefully rather than crashing.
        decision = PlannerDecision(
            id=f"plan_error_{uuid.uuid4().hex[:6]}",
            action="chat",
            reason="Planner encountered an error.",
            response=f"I'm sorry, I encountered an error while processing your request: {exc}",
        )

    # For chat/done: append the assistant response to conversation
    if decision.action in ("chat", "done") and decision.response:
        assistant_msg = _make_message("assistant", decision.response)
        state.conversation_manager.append_message(conv.id, assistant_msg)
        conv.updated_at = _now()

    logger.info(
        "ChatManager: decision for conversation %s: action=%s",
        conv.id, decision.action,
    )
    
    import asyncio
    asyncio.create_task(ws.broadcast_event("planner_decision", {
        "conversation_id": conv.id,
        "action": decision.action,
        "reason": decision.reason,
    }))
    
    asyncio.create_task(ws.broadcast_event("conversation_updated", {
        "conversation_id": conv.id,
        "messages": [m.to_dict() for m in conv.messages],
        "updated_at": conv.updated_at,
    }))

    return conv, decision
