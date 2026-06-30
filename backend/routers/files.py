"""GET /api/files (tree) and GET /api/files/content?path=... (read one
file). Read-only — writes only ever happen via the agent + firewall."""

from fastapi import APIRouter, HTTPException, Query

from agent import workspace

router = APIRouter(prefix="/api/files", tags=["files"])


@router.get("")
async def get_tree():
    return {"tree": workspace.list_tree()}


@router.get("/content")
async def get_content(path: str = Query(...)):
    try:
        content = workspace.read(path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"File not found: {path}")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"path": path, "content": content}