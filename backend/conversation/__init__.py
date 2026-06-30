"""
SecureFlow v2 conversation layer.

This package introduces the conversation-first architecture. It is
additive — the existing task-runner flow continues working unchanged.

Public modules:
  - planner:      decides the next action (LLM-backed)
  - chat_manager: orchestrates a single conversation turn
  - history:      formats conversation history for prompts
  - memory:       trims conversation history to a manageable size
  - context:      builds PlannerContext from conversation + workspace state
"""
