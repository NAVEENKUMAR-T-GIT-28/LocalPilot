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
from agent.orchestrator import run_task

router = APIRouter(prefix="/api/chat", tags=["chat"])


class TaskRequest(BaseModel):
    request: str


class TaskResponse(BaseModel):
    task_id: str


async def _run_and_broadcast(task_id: str, user_request: str) -> None:
    try:
        async for record in run_task(task_id, user_request):
            await ws.broadcast("step", record)
            if record.get("filename") and record.get("decision") in ("allow",):
                from agent import workspace
                await ws.broadcast("files_updated", workspace.list_tree())
            if record.get("done"):
                state.active_task.status = "done"
                await ws.broadcast("task_status", state.active_task.to_dict())
                return
        state.active_task.status = "done"
        await ws.broadcast("task_status", state.active_task.to_dict())
    except asyncio.CancelledError:
        if state.active_task is not None:
            state.active_task.status = "stopped"
            await ws.broadcast("task_status", state.active_task.to_dict())
        raise
    except Exception as exc:
        if state.active_task is not None:
            state.active_task.status = "error"
            await ws.broadcast("task_status", state.active_task.to_dict())
        await ws.broadcast("step", {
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