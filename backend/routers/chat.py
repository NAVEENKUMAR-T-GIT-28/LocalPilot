"""
POST /api/chat/task starts an agent task as a background asyncio task and
returns immediately with a task_id; step-by-step progress is pushed over
the WebSocket ('step' events) as the orchestrator yields, not returned in
this response. POST /api/chat/stop/{task_id} requests cancellation.
"""

import asyncio
import uuid

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import state
import ws
from agent.multi_step import run_task

router = APIRouter(prefix="/api/chat", tags=["chat"])


class TaskRequest(BaseModel):
    request: str


class TaskResponse(BaseModel):
    task_id: str


class ChatMessageRequest(BaseModel):
    conversation_id: str
    message: str


class ChatMessageResponse(BaseModel):
    conversation_id: str
    assistant: str | None = None
    planner_action: str
    tool_result: dict | None = None


async def _run_and_broadcast(task_id: str, user_request: str) -> None:
    try:
        async for record in run_task(task_id, user_request):
            await ws.broadcast_event("step", record)
            if record.get("filename") and record.get("decision") in ("allow",):
                import workspace
                tree = workspace.list_tree()
                await ws.broadcast_event("files_updated", tree)
                await ws.broadcast_event("workspace_updated", {"tree": tree})
            if record.get("done"):
                state.active_task.status = "done"
                await ws.broadcast_event("task_status", state.active_task.to_dict())
                await ws.broadcast_event("task_completed", {"conversation_id": None, "task_id": task_id, "status": "done"})
                return
        state.active_task.status = "done"
        await ws.broadcast_event("task_status", state.active_task.to_dict())
        await ws.broadcast_event("task_completed", {"conversation_id": None, "task_id": task_id, "status": "done"})
    except asyncio.CancelledError:
        if state.active_task is not None:
            state.active_task.status = "stopped"
            await ws.broadcast_event("task_status", state.active_task.to_dict())
            await ws.broadcast_event("task_cancelled", {"conversation_id": None, "task_id": task_id})
        raise
    except Exception as exc:
        if state.active_task is not None:
            state.active_task.status = "error"
            await ws.broadcast_event("task_status", state.active_task.to_dict())
            await ws.broadcast_event("task_failed", {"conversation_id": None, "task_id": task_id, "error": str(exc)})
        await ws.broadcast_event("step", {
            "step_number": -1, "reason": f"Task failed: {exc}",
            "filename": None, "action": None, "check_id": None,
            "decision": "error", "done": True,
        })


@router.post("/task", response_model=TaskResponse)
async def start_task(body: TaskRequest):
    if state.active_task is not None and state.active_task.status == "running":
        raise HTTPException(status_code=409, detail="A task is already running. Stop it first.")

    task_id = uuid.uuid4().hex[:8]
    state.active_task = state.TaskState(task_id=task_id, user_request=body.request)

    asyncio.create_task(_run_and_broadcast(task_id, body.request))
    return TaskResponse(task_id=task_id)


@router.post("/stop/{task_id}")
async def stop_task(task_id: str):
    if state.active_task is None or state.active_task.task_id != task_id:
        raise HTTPException(status_code=404, detail="No such running task.")
    state.active_task.cancel_requested = True
    return {"status": "stopping"}


@router.post("/message", response_model=ChatMessageResponse)
async def handle_chat_message(body: ChatMessageRequest):
    from conversation import chat_manager
    from agent.executor import ExecutionContext, execute_decision
    
    # 1. Handle conversation turn
    conv, decision = await chat_manager.handle_message(
        body.conversation_id, body.message
    )
    
    result_dict = None
    # 2. Execute decision if it's a tool action
    if decision.action not in ("chat", "done"):
        context = ExecutionContext(conversation_id=body.conversation_id)
        result = await execute_decision(decision, context)
        result_dict = result.to_dict()
        
    # 3. Return response
    return ChatMessageResponse(
        conversation_id=conv.id,
        assistant=decision.response or decision.reason,
        planner_action=decision.action,
        tool_result=result_dict
    )