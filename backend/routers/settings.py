"""GET/PUT /api/settings, GET /api/settings/models. Everything the
frontend's Settings tab needs — no env files, no restarts."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import config
from llm.registry import get_provider

router = APIRouter(prefix="/api/settings", tags=["settings"])


class SettingsUpdate(BaseModel):
    llm_provider: str | None = None
    llm_model: str | None = None
    ollama_url: str | None = None
    system_prompt: str | None = None
    workspace_dir: str | None = None
    max_steps_per_task: int | None = None


@router.get("")
async def get_settings():
    return config.get_settings()


@router.put("")
async def update_settings(body: SettingsUpdate):
    partial = {k: v for k, v in body.model_dump().items() if v is not None}
    return config.update_settings(partial)


@router.get("/models")
async def list_models():
    try:
        provider = get_provider()
        models = await provider.list_models()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not reach Ollama: {exc}")
    return {"models": models}