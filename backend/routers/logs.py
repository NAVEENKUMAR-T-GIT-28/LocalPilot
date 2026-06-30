"""GET/DELETE /api/logs — the Audit Log tab's backing endpoint."""

from fastapi import APIRouter

from firewall import audit

router = APIRouter(prefix="/api/logs", tags=["logs"])


@router.get("")
async def get_logs():
    return audit.get_log()


@router.delete("")
async def clear_logs():
    audit.clear_log()
    return {"cleared": True}