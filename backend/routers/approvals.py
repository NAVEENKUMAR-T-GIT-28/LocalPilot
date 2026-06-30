"""GET /api/pending and POST /api/decide/{check_id} — the human side of the
SecureFlow approval gate."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import state
from firewall import guard

router = APIRouter(prefix="/api", tags=["approvals"])


class DecisionRequest(BaseModel):
    decision: str  # "allow" | "block"
    reason: str | None = ""


@router.get("/pending")
async def list_pending():
    return state.get_pending_list()


@router.post("/decide/{check_id}")
async def decide(check_id: str, body: DecisionRequest):
    if body.decision not in ("allow", "block"):
        raise HTTPException(status_code=400, detail="decision must be 'allow' or 'block'")

    resolved = guard.resolve_pending(check_id, body.decision, body.reason or "")
    if not resolved:
        raise HTTPException(status_code=404, detail="Unknown or already-resolved check_id")

    return {"check_id": check_id, "decision": body.decision}