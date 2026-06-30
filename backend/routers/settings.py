"""GET/PUT /api/settings, GET /api/settings/models. Everything the
frontend's Settings tab needs — no env files, no restarts."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import config
from llm.registry import from_settings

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
    
    if "llm_provider" in partial:
        from llm.registry import _PROVIDERS
        if partial["llm_provider"] not in _PROVIDERS:
            raise HTTPException(status_code=400, detail="Unknown LLM provider")
            
    return config.update_settings(partial)


@router.get("/models")
async def list_models():
    try:
        provider = from_settings()
        models = await provider.list_models()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not reach Ollama: {exc}")
    return {"models": models}