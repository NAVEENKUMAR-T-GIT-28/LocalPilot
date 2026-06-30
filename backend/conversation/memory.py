"""
Memory — simple conversation history trimming.

Keeps only the last N messages from a conversation. No token counting,
no summarization, no embeddings, no persistence. Intentionally simple;
sophistication is a future enhancement.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from state import Message


# Default window size — how many recent messages to keep when trimming.
DEFAULT_WINDOW_SIZE = 20


def trim_messages(
    messages: list[Message],
    window_size: int = DEFAULT_WINDOW_SIZE,
) -> list[Message]:
    """Return the last `window_size` messages.

    If the conversation is shorter than the window, returns all messages.
    System messages (role="system") are always preserved regardless of
    their position, so the model always sees the system prompt.
    """
    if len(messages) <= window_size:
        return list(messages)

    # Preserve any system messages from outside the window
    system_msgs = [m for m in messages[:-window_size] if m.role == "system"]
    recent = messages[-window_size:]

    return system_msgs + recent
