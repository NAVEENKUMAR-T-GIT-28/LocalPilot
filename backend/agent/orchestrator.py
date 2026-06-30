"""
The agent orchestrator: one async generator function, no framework.

Each iteration:
  1. Cheaply finds relevant existing files (small LLM call over filenames
     only, or none if the workspace is empty).
  2. Makes ONE LLM call with the task, file tree, relevant file contents,
     and progress so far, asking for exactly one next file action (or
     "done"), as a single structured JSON response.
  3. Submits that action to the SecureFlow firewall — the only path to
     actually touching the workspace.
  4. Writes/deletes the file if (and only if) the firewall allows it.
  5. Yields a StepRecord describing what happened, then loops.

A rejected or failed step does not crash the task: it's recorded and the
loop continues, so the model can see what happened and adjust.
"""

import uuid
from typing import AsyncIterator

import config
import state
from agent import prompts, workspace
from firewall import guard
from llm.registry import get_provider


async def _get_relevant_files(user_request: str, tree: list[str], history_summary: str) -> list[str]:
    if not tree:
        return []

    provider = get_provider()
    messages = prompts.build_relevance_prompt(user_request, tree, history_summary)
    try:
        raw = await provider.chat(messages, json_mode=True)
        import json
        data = json.loads(raw)
        files = data.get("relevant_files", [])
        # Only keep files that actually exist in the tree — don't trust
        # the model blindly.
        tree_set = set(tree)
        return [f for f in files if f in tree_set][:5]
    except Exception:
        # If the relevance pass fails for any reason, fail safe: read
        # nothing extra rather than crash the step. The main step prompt
        # still has the full file tree to work from.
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

        provider = get_provider()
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