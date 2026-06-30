"""
Planner — the brain of SecureFlow v2.

Contains only planner logic. Receives a PlannerContext, calls the LLM
once with json_mode=True, validates the response, and returns a
PlannerDecision.

The planner NEVER:
  - reads files
  - executes tools
  - touches the workspace
  - performs approvals

The planner only decides.
"""

from __future__ import annotations

import json
import logging
import uuid
from dataclasses import dataclass, field
from typing import Optional

from conversation.context import PlannerContext
from llm.registry import from_settings
logger = logging.getLogger(__name__)

# ── Valid planner actions ───────────────────────────────────────────────

VALID_ACTIONS = frozenset({
    "chat",
    "search",
    "read_file",
    "write_file",
    "delete_file",
    "multi_step_agent",
    "done",
})


# ── PlannerDecision ─────────────────────────────────────────────────────

@dataclass
class PlannerDecision:
    """Structured output from the planner.

    The planner returns exactly one decision per invocation. The
    executor (Step 3) will act on it; the planner never executes.
    """
    id: str
    action: str                                   # one of VALID_ACTIONS
    arguments: dict = field(default_factory=dict)  # action-specific args
    reason: str = ""                               # user-facing explanation
    response: str = ""                             # for chat/done: the text to send

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "action": self.action,
            "arguments": self.arguments,
            "reason": self.reason,
            "response": self.response,
        }


# ── Prompt construction ─────────────────────────────────────────────────

PLANNER_SYSTEM_PROMPT = """You are SecureFlow Planner — the decision-making brain of an AI coding assistant.

You receive a user message, conversation history, a workspace file tree, and relevant file contents.

You must respond with ONLY a single JSON object choosing exactly ONE action. No other text.

Available actions and their required fields:

1. Chat response (no tool needed):
{"action": "chat", "response": "<your answer>", "reason": "<why>"}

2. Read a file:
{"action": "read_file", "arguments": {"path": "<relative path>"}, "reason": "<why>"}

3. Search the workspace:
{"action": "search", "arguments": {"query": "<search term>"}, "reason": "<why>"}

4. Write/create a file (requires approval):
{"action": "write_file", "arguments": {"path": "<relative path>", "content": "<full file content>"}, "reason": "<why>"}

5. Delete a file (requires approval):
{"action": "delete_file", "arguments": {"path": "<relative path>"}, "reason": "<why>"}

6. Multi-step coding agent (for complex, multi-file tasks):
{"action": "multi_step_agent", "arguments": {"task": "<task description>"}, "reason": "<why>"}

7. Task complete:
{"action": "done", "response": "<final summary>", "reason": "<why>"}

Rules:
- Choose "chat" for questions, explanations, or anything that doesn't need file operations.
- Choose a file tool for specific, targeted file operations.
- Choose "multi_step_agent" only for complex tasks that require multiple coordinated file changes.
- Choose "done" only when explicitly finishing a multi-turn tool sequence.
- Respond with raw JSON only. No markdown fences, no extra text.
- "reason" should be short and user-facing.
- "response" is required for "chat" and "done" actions."""


def _build_planner_messages(ctx: PlannerContext) -> list[dict]:
    """Build the message list for the planner LLM call."""
    # Start with planner system prompt, augmented with user's custom system prompt
    system = PLANNER_SYSTEM_PROMPT
    if ctx.system_prompt:
        system += f"\n\nAdditional instructions from the user:\n{ctx.system_prompt}"

    messages: list[dict] = [{"role": "system", "content": system}]

    # Include conversation history (already formatted by context.py)
    messages.extend(ctx.prompt_messages)

    # Build the user prompt with workspace context
    parts: list[str] = []

    if ctx.workspace_tree:
        tree_text = "\n".join(ctx.workspace_tree)
        parts.append(f"Workspace files:\n{tree_text}")

    if ctx.relevant_files:
        files_text = "\n\n".join(
            f"--- {path} ---\n{content}"
            for path, content in ctx.relevant_files.items()
        )
        parts.append(f"Relevant file contents:\n{files_text}")

    parts.append(f"User message: {ctx.user_message}")

    # Append as the final user message
    messages.append({"role": "user", "content": "\n\n".join(parts)})

    return messages


# ── Core planner function ───────────────────────────────────────────────

def _parse_decision(raw: str) -> PlannerDecision:
    """Parse and validate the LLM's JSON response into a PlannerDecision.

    Raises ValueError on malformed responses — callers should treat this
    as a recoverable error.
    """
    text = raw.strip()

    # Be lenient about accidental code fences
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()

    data = json.loads(text)

    if not isinstance(data, dict):
        raise ValueError("Planner response was not a JSON object")

    action = data.get("action")
    if action not in VALID_ACTIONS:
        raise ValueError(f"Invalid planner action: {action!r}. "
                         f"Must be one of: {', '.join(sorted(VALID_ACTIONS))}")

    decision_id = f"plan_{uuid.uuid4().hex[:8]}"

    return PlannerDecision(
        id=decision_id,
        action=action,
        arguments=data.get("arguments", {}),
        reason=data.get("reason", ""),
        response=data.get("response", ""),
    )


async def plan_next_action(ctx: PlannerContext) -> PlannerDecision:
    """Call the LLM to decide the next action.

    Parameters
    ----------
    ctx : PlannerContext
        All the context the planner needs, built by context.build_context().

    Returns
    -------
    PlannerDecision
        Exactly one action. Never executed here.

    Raises
    ------
    ValueError
        If the LLM response cannot be parsed into a valid decision.
    Exception
        If the LLM provider itself fails (network, timeout, etc.).
    """
    messages = _build_planner_messages(ctx)

    logger.info("Planner: calling LLM for conversation %s", ctx.conversation_id)

    provider = from_settings()
    raw = await provider.chat(messages, json_mode=True)

    logger.debug("Planner raw response: %s", raw[:500])

    decision = _parse_decision(raw)

    logger.info(
        "Planner decision: action=%s reason=%s (conversation=%s)",
        decision.action, decision.reason, ctx.conversation_id,
    )

    return decision
