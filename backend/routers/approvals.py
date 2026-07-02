"""GET /api/pending and POST /api/decide/{check_id} — the human side of the
SecureFlow approval gate."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from firewall import approval
import ws

router = APIRouter(prefix="/api", tags=["approvals"])


class DecisionRequest(BaseModel):
    decision: str  # "allow" | "block"
    reason: str | None = ""


@router.get("/pending")
async def list_pending():
    return approval.list_pending()


@router.post("/decide/{check_id}")
async def decide(check_id: str, body: DecisionRequest):
    if body.decision not in ("allow", "block"):
        raise HTTPException(status_code=400, detail="decision must be 'allow' or 'block'")

    resolved = approval.resolve(check_id, body.decision, body.reason or "")
    if not resolved:
        raise HTTPException(status_code=404, detail="Unknown or already-resolved check_id")

    import asyncio
    asyncio.create_task(ws.broadcast_event("approval_resolved", {
        "approval_id": check_id,
        "decision": body.decision,
        "reason": body.reason or ""
    }))
    
    from firewall import audit
    audit.update_check(check_id, body.decision, body.reason or "")
    
    asyncio.create_task(ws.broadcast_event("pending_updated", approval.list_pending()))
    asyncio.create_task(ws.broadcast_event("logs_updated", {}))

    return {"check_id": check_id, "decision": body.decision}