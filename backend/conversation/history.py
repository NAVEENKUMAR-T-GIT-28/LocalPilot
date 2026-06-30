"""
History — formats conversation history for prompts.

Responsible only for serialization of Message objects into prompt-ready
text. No LLM calls, no filesystem access, no execution.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from state import Message


def format_messages_for_prompt(messages: list[Message]) -> list[dict]:
    """Convert a list of Message dataclasses into the [{role, content}]
    format expected by LLM providers.

    Tool messages are folded into a single "assistant" turn that
    describes what happened, since most LLM APIs only understand
    system/user/assistant roles.
    """
    prompt_messages: list[dict] = []

    for msg in messages:
        if msg.role == "tool":
            # Fold tool results into an assistant-style summary so the
            # LLM can reason about what happened.
            parts = [f"[Tool result] {msg.content}"]
            for tr in msg.tool_results:
                tool = tr.get("tool", "unknown")
                result = tr.get("result", "")
                parts.append(f"  {tool}: {result}")
            prompt_messages.append({
                "role": "assistant",
                "content": "\n".join(parts),
            })
        else:
            prompt_messages.append({
                "role": msg.role,
                "content": msg.content,
            })

    return prompt_messages


def format_history_summary(messages: list[Message]) -> str:
    """Produce a compact text summary of the conversation so far.

    Used when the planner needs a one-block overview of what has
    happened rather than the full message list (e.g. for the multi-step
    agent's history_summary field).
    """
    if not messages:
        return "(no conversation history)"

    lines: list[str] = []
    for msg in messages:
        role_label = msg.role.capitalize()
        # Truncate long content for the summary
        content_preview = msg.content[:150].replace("\n", " ")
        if len(msg.content) > 150:
            content_preview += "..."
        lines.append(f"{role_label}: {content_preview}")

        # Note any tool activity
        for tc in msg.tool_calls:
            tool = tc.get("tool", "unknown")
            lines.append(f"  → called {tool}")
        for tr in msg.tool_results:
            tool = tr.get("tool", "unknown")
            decision = tr.get("decision", "")
            lines.append(f"  ← {tool} ({decision})")

    return "\n".join(lines)
