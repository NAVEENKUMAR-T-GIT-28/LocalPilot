"""
Multi-step agent loop.

Drives the planner and executor in a loop for complex tasks. It feeds
tool results back into the conversation history and queries the planner
again until the planner decides it is "done".

Also houses the legacy task runner (v1) to preserve backward compatibility.
"""

from __future__ import annotations

import logging
import uuid
from typing import TYPE_CHECKING, AsyncIterator

import config
import state
from agent import prompts, workspace
from conversation import chat_manager
from firewall import guard
from llm.registry import from_settings
import ws
if TYPE_CHECKING:
    from agent.executor import ExecutionContext

logger = logging.getLogger(__name__)

MAX_ITERATIONS = 15


async def run_multi_step_agent(
    task_description: str,
    context: ExecutionContext,
) -> None:
    """Run the planner/executor loop until 'done'.

    Parameters
    ----------
    task_description : str
        The user's initial prompt or the task description from the
        multi_step_agent tool.
    context : ExecutionContext
        Managers required for execution.
    """
    logger.info("MultiStep: starting loop for conversation %s", context.conversation_id)
    
    current_prompt = task_description
    iterations = 0
    
    import asyncio
    asyncio.create_task(ws.broadcast_event("task_started", {
        "conversation_id": context.conversation_id,
        "task_description": task_description,
    }))
    
    try:
        while iterations < MAX_ITERATIONS:
            iterations += 1
        
            # 1. Ask planner what to do
            conv, decision = await chat_manager.handle_message(
                conversation_id=context.conversation_id,
                user_content=current_prompt,
            )
            
            # 2. Check for exit conditions
            if decision.action == "done":
                logger.info("MultiStep: finished (done) in %d iterations", iterations)
                break
                
            if decision.action == "chat" and not decision.arguments:
                logger.info("MultiStep: finished (chat) in %d iterations", iterations)
                break
    
            # 3. Execute the decision
            from agent.executor import execute_decision
            result = await execute_decision(decision, context)
            
            # 4. Feed the result back into the conversation
            from conversation.chat_manager import _make_message
            
            tool_msg = _make_message(
                role="tool",
                content=f"Executed {decision.action}",
                tool_calls=[{
                    "tool": decision.action,
                    "arguments": decision.arguments,
                }],
                tool_results=[{
                    "tool": decision.action,
                    "result": result.output if result.success else (result.error or ""),
                    "decision": "allowed" if result.success else "failed",
                }],
            )
            state.conversation_manager.append_message(context.conversation_id, tool_msg)
            
            asyncio.create_task(ws.broadcast_event("step", {
                "conversation_id": context.conversation_id,
                "step_number": iterations,
                "action": decision.action,
                "result": result.output if result.success else result.error
            }))
            
            asyncio.create_task(ws.broadcast_event("conversation_updated", {
                "conversation_id": context.conversation_id,
            }))
            
            # For the next iteration, the user prompt is empty because we just
            # want the planner to react to the tool result.
            current_prompt = "Tool execution completed. Decide next action."
            
        if iterations >= MAX_ITERATIONS:
            logger.warning("MultiStep: hit max iterations (%d) for conversation %s", 
                           MAX_ITERATIONS, context.conversation_id)
            
        asyncio.create_task(ws.broadcast_event("task_completed", {
            "conversation_id": context.conversation_id,
            "iterations": iterations,
        }))
    except Exception as exc:
        asyncio.create_task(ws.broadcast_event("task_failed", {
            "conversation_id": context.conversation_id,
            "error": str(exc),
        }))
        raise


# ── Legacy v1 Task Runner (Compatibility Shim) ──────────────────────────

async def _get_relevant_files(user_request: str, tree: list[str], history_summary: str) -> list[str]:
    if not tree:
        return []

    provider = from_settings()
    messages = prompts.build_relevance_prompt(user_request, tree, history_summary)
    try:
        raw = await provider.chat(messages, json_mode=True)
        import json
        data = json.loads(raw)
        files = data.get("relevant_files", [])
        # Only keep files that actually exist in the tree
        tree_set = set(tree)
        return [f for f in files if f in tree_set][:5]
    except Exception:
        return []


async def run_task(task_id: str, user_request: str) -> AsyncIterator[dict]:
    settings = config.get_settings()
    max_steps = settings.get("max_steps_per_task", 25)

    history: list[dict] = []

    for step_number in range(1, max_steps + 1):
        task = state.active_task
        if task is not None and task.cancel_requested:
            yield {"step_number": step_number, "reason": "Task stopped by user.",
                   "filename": None, "action": None, "check_id": None,
                   "decision": None, "done": True}
            return

        tree = workspace.list_tree()
        history_summary = prompts.summarize_history(history)

        relevant_files = await _get_relevant_files(user_request, tree, history_summary)
        relevant_contents = {}
        for f in relevant_files:
            try:
                relevant_contents[f] = workspace.read(f)
            except FileNotFoundError:
                continue

        provider = from_settings()
        messages = prompts.build_step_prompt(
            system_prompt=settings.get("system_prompt", ""),
            user_request=user_request,
            tree=tree,
            relevant_contents=relevant_contents,
            history_summary=history_summary,
        )

        try:
            raw = await provider.chat(messages, json_mode=True)
            step = prompts.parse_step_response(raw)
        except Exception as exc:
            record = {
                "step_number": step_number,
                "reason": f"Model response could not be parsed: {exc}",
                "filename": None, "action": None, "check_id": None,
                "decision": "error", "done": False,
            }
            history.append(record)
            yield record
            continue

        if step["done"]:
            record = {
                "step_number": step_number, "reason": step["reason"],
                "filename": None, "action": None, "check_id": None,
                "decision": None, "done": True,
            }
            yield record
            return

        tool_name = "delete_file" if step["action"] == "delete" else "write_file"
        check_id = uuid.uuid4().hex[:8]

        decision = await guard.require_approval(
            tool_name, {"filename": step["filename"], "content": step.get("content", "")}
        )

        if decision.allowed:
            try:
                if step["action"] == "delete":
                    workspace.delete(step["filename"])
                else:
                    workspace.write(step["filename"], step.get("content", ""))
                final_decision = "allow"
            except Exception as exc:
                final_decision = f"error: {exc}"
        else:
            final_decision = decision.reason or "block"

        record = {
            "step_number": step_number,
            "reason": step["reason"],
            "filename": step["filename"],
            "action": step["action"],
            "check_id": check_id,
            "decision": final_decision,
            "done": False,
        }
        history.append(record)
        yield record

    # Hit max_steps_per_task without the model signalling done.
    yield {
        "step_number": max_steps + 1,
        "reason": f"Stopped after reaching the {max_steps}-step limit for this task.",
        "filename": None, "action": None, "check_id": None,
        "decision": None, "done": True,
    }
