"""
Tool Registry — maps planner actions to concrete tool implementations.

Each tool owns its own execution logic. Tools do not call other tools
directly, nor do they call the planner. They accept arguments and an
ExecutionContext, and return a ToolResult.
"""

from __future__ import annotations

import json
from typing import TYPE_CHECKING, Any, Protocol

import firewall
import ws
from workspace import delete_file, list_files as list_tree, read_file, search_files, write_file

if TYPE_CHECKING:
    from agent.executor import ExecutionContext, ToolResult


class ToolProtocol(Protocol):
    async def execute(self, arguments: dict[str, Any], context: ExecutionContext) -> ToolResult:
        ...


class ChatTool:
    """Handles conversational responses that don't need workspace actions."""
    async def execute(self, arguments: dict[str, Any], context: ExecutionContext) -> ToolResult:
        from agent.executor import ToolResult
        return ToolResult(
            success=True,
            tool="chat",
            arguments=arguments,
            output="Message delivered.",
        )


class SearchTool:
    """Searches the workspace."""
    async def execute(self, arguments: dict[str, Any], context: ExecutionContext) -> ToolResult:
        from agent.executor import ToolResult
        query = arguments.get("query", "")
        if not query:
            return ToolResult(
                success=False,
                tool="search",
                arguments=arguments,
                output="",
                error="Search query is required.",
            )
            
        results = search_files(query)
        output = json.dumps(results, indent=2)
        
        return ToolResult(
            success=True,
            tool="search",
            arguments=arguments,
            output=output or "No results found.",
        )


class ReadFileTool:
    """Reads a file from the workspace."""
    async def execute(self, arguments: dict[str, Any], context: ExecutionContext) -> ToolResult:
        from agent.executor import ToolResult
        path = arguments.get("path")
        if not path:
            return ToolResult(
                success=False,
                tool="read_file",
                arguments=arguments,
                output="",
                error="File path is required.",
            )
            
        try:
            content = read_file(path)
            return ToolResult(
                success=True,
                tool="read_file",
                arguments=arguments,
                output=content,
            )
        except Exception as e:
            return ToolResult(
                success=False,
                tool="read_file",
                arguments=arguments,
                output="",
                error=f"Failed to read file: {e}",
            )


class WriteFileTool:
    """Writes a file to the workspace (protected)."""
    async def execute(self, arguments: dict[str, Any], context: ExecutionContext) -> ToolResult:
        from agent.executor import ToolResult
        path = arguments.get("path")
        content = arguments.get("content", "")
        
        if not path:
            return ToolResult(
                success=False,
                tool="write_file",
                arguments=arguments,
                output="",
                error="File path is required.",
            )
            
        fw_res = firewall.check("write_file", arguments, conversation_id=context.conversation_id)
        
        import asyncio
        asyncio.create_task(ws.broadcast_event("logs_updated", {}))
        
        if fw_res.requires_approval:
            asyncio.create_task(ws.broadcast_event("approval_created", {
                "approval_id": fw_res.approval_id,
                "tool": "write_file",
                "arguments": arguments,
            }))
            asyncio.create_task(ws.broadcast_event("pending_updated", firewall.approval.list_pending()))
            # Tool blocks here waiting for the human decision
            decision, reason = await firewall.wait_for_approval(fw_res.approval_id)
            if decision != "allow":
                return ToolResult(
                    success=False,
                    tool="write_file",
                    arguments=arguments,
                    output="",
                    error=f"Blocked by user: {reason}",
                )
        elif not fw_res.allowed:
            return ToolResult(
                success=False,
                tool="write_file",
                arguments=arguments,
                output="",
                error=f"Blocked by firewall: {fw_res.reason}",
            )
            
        try:
            write_file(path, content)
            asyncio.create_task(ws.broadcast_event("file_changed", {"path": path}))
            asyncio.create_task(ws.broadcast_event("workspace_updated", {"tree": list_tree()}))
            
            return ToolResult(
                success=True,
                tool="write_file",
                arguments=arguments,
                output=f"Successfully wrote {len(content)} bytes to {path}.",
            )
        except Exception as e:
            return ToolResult(
                success=False,
                tool="write_file",
                arguments=arguments,
                output="",
                error=f"Failed to write file: {e}",
            )


class DeleteFileTool:
    """Deletes a file from the workspace (protected)."""
    async def execute(self, arguments: dict[str, Any], context: ExecutionContext) -> ToolResult:
        from agent.executor import ToolResult
        path = arguments.get("path")
        
        if not path:
            return ToolResult(
                success=False,
                tool="delete_file",
                arguments=arguments,
                output="",
                error="File path is required.",
            )
            
        fw_res = firewall.check("delete_file", arguments, conversation_id=context.conversation_id)
        
        import asyncio
        asyncio.create_task(ws.broadcast_event("logs_updated", {}))
        
        if fw_res.requires_approval:
            asyncio.create_task(ws.broadcast_event("approval_created", {
                "approval_id": fw_res.approval_id,
                "tool": "delete_file",
                "arguments": arguments,
            }))
            asyncio.create_task(ws.broadcast_event("pending_updated", firewall.approval.list_pending()))
            # Tool blocks here waiting for the human decision
            decision, reason = await firewall.wait_for_approval(fw_res.approval_id)
            if decision != "allow":
                return ToolResult(
                    success=False,
                    tool="delete_file",
                    arguments=arguments,
                    output="",
                    error=f"Blocked by user: {reason}",
                )
        elif not fw_res.allowed:
            return ToolResult(
                success=False,
                tool="delete_file",
                arguments=arguments,
                output="",
                error=f"Blocked by firewall: {fw_res.reason}",
            )
            
        try:
            delete_file(path)
            asyncio.create_task(ws.broadcast_event("file_deleted", {"path": path}))
            asyncio.create_task(ws.broadcast_event("workspace_updated", {"tree": list_tree()}))
            
            return ToolResult(
                success=True,
                tool="delete_file",
                arguments=arguments,
                output=f"Successfully deleted {path}.",
            )
        except Exception as e:
            return ToolResult(
                success=False,
                tool="delete_file",
                arguments=arguments,
                output="",
                error=f"Failed to delete file: {e}",
            )


class MultiStepTool:
    """Delegates to the multi-step agent loop."""
    async def execute(self, arguments: dict[str, Any], context: ExecutionContext) -> ToolResult:
        from agent.executor import ToolResult
        from agent.multi_step import run_multi_step_agent
        
        import state
        
        if state.task_manager.has_running_task(context.conversation_id):
            return ToolResult(
                success=False,
                tool="multi_step_agent",
                arguments=arguments,
                output="",
                error="Cannot recursively execute multi_step_agent.",
            )
            
        task = arguments.get("task", "No task provided")
        
        # Delegate to the multi-step loop
        await run_multi_step_agent(task, context)
        
        return ToolResult(
            success=True,
            tool="multi_step_agent",
            arguments=arguments,
            output="Multi-step agent completed.",
        )


class DoneTool:
    """Signals that a multi-turn sequence is complete."""
    async def execute(self, arguments: dict[str, Any], context: ExecutionContext) -> ToolResult:
        from agent.executor import ToolResult
        return ToolResult(
            success=True,
            tool="done",
            arguments=arguments,
            output="Task completed.",
        )


# The master registry used by the executor
TOOL_REGISTRY: dict[str, ToolProtocol] = {
    "chat": ChatTool(),
    "search": SearchTool(),
    "read_file": ReadFileTool(),
    "write_file": WriteFileTool(),
    "delete_file": DeleteFileTool(),
    "multi_step_agent": MultiStepTool(),
    "done": DoneTool(),
}
