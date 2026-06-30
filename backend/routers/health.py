"""
Health check endpoints.
"""

from fastapi import APIRouter

import config
import state
import ws

router = APIRouter(tags=["health"])


@router.get("/")
@router.get("/health")
@router.get("/ready")
@router.get("/api/health")  # Legacy v1 support
async def health():
    settings = config.get_settings()
    
    return {
        "status": "ok",
        "version": "v2",
        "workspace_configured": bool(settings.get("workspace_dir")),
        "provider": settings.get("llm_provider", "ollama"),
        "websocket_active": len(state.ws_connections) > 0,
    }
