"""GET/PUT /api/rules — the Tool Permissions tab's backing endpoint."""

from fastapi import APIRouter
from pydantic import BaseModel

import config

router = APIRouter(prefix="/api/rules", tags=["rules"])

VALID_DECISIONS = {"allow", "block", "pending"}


class RulesUpdate(BaseModel):
    read_file: str | None = None
    write_file: str | None = None
    delete_file: str | None = None
    list_files: str | None = None
    search_files: str | None = None


@router.get("")
async def get_rules():
    return config.get_rules()


@router.put("")
async def update_rules(body: RulesUpdate):
    partial = {
        k: v for k, v in body.model_dump().items()
        if v is not None and v in VALID_DECISIONS
    }
    return config.update_rules(partial)