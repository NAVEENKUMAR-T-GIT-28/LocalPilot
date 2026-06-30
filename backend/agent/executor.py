"""
Executor — executes planner decisions.

The executor never makes decisions. It accepts a PlannerDecision and
an ExecutionContext, locates the corresponding tool in the registry,
executes it, and returns a ToolResult. It knows nothing about prompts,
conversations, LLMs, or routers.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Optional

from agent.tools import TOOL_REGISTRY
from conversation.planner import PlannerDecision
import ws

logger = logging.getLogger(__name__)


@dataclass
class ExecutionContext:
    """Everything needed to execute a tool.

    Passed into the executor and down to the tools. Allows adding new
    managers without changing function signatures everywhere.
    """
    conversation_id: str
    # These are placeholders for now. In Step 4/5, these will be populated
    # with the actual manager instances from state.py.
    workspace_manager: Optional[object] = None
    approval_manager: Optional[object] = None
    task_manager: Optional[object] = None


@dataclass
class ToolResult:
    """Structured output from a tool execution."""
    success: bool
    tool: str
    arguments: dict
    output: str
    error: Optional[str] = None
    requires_approval: bool = False
    approval_id: Optional[str] = None

    def to_dict(self) -> dict:
        return {
            "success": self.success,
            "tool": self.tool,
            "arguments": self.arguments,
            "output": self.output,
            "error": self.error,
            "requires_approval": self.requires_approval,
            "approval_id": self.approval_id,
        }


async def execute_decision(
    decision: PlannerDecision,
    context: ExecutionContext,
) -> ToolResult:
    """Execute a single planner decision.

    Parameters
    ----------
    decision : PlannerDecision
        The action to perform.
    context : ExecutionContext
        Managers and context required for execution.

    Returns
    -------
    ToolResult
        The result of the execution.
    """
    logger.info(
        "Executor: running tool %s for conversation %s",
        decision.action, context.conversation_id,
    )

    tool = TOOL_REGISTRY.get(decision.action)
    if not tool:
        logger.error("Executor: unknown tool %s", decision.action)
        return ToolResult(
            success=False,
            tool=decision.action,
            arguments=decision.arguments,
            output="",
            error=f"Unknown tool: {decision.action}",
        )

    try:
        import asyncio
        asyncio.create_task(ws.broadcast_event("tool_started", {
            "conversation_id": context.conversation_id,
            "tool": decision.action,
            "arguments": decision.arguments,
        }))
        
        # Each tool implements an async execute() method
        result = await tool.execute(decision.arguments, context)
        
        asyncio.create_task(ws.broadcast_event("tool_finished", result.to_dict()))
        
        return result
    except Exception as exc:
        logger.error(
            "Executor: tool %s failed: %s",
            decision.action, exc, exc_info=True,
        )
        return ToolResult(
            success=False,
            tool=decision.action,
            arguments=decision.arguments,
            output="",
            error=f"Tool execution failed: {exc}",
        )
