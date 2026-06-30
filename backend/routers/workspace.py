"""
Workspace router. Exposes file tree, content, and search.
"""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

import workspace

router = APIRouter(tags=["workspace"])

class SearchRequest(BaseModel):
    query: str

@router.get("/api/files")
async def get_tree():
    """Legacy v1 endpoint for fetching the file tree."""
    return {"tree": workspace.list_tree()}


@router.get("/api/files/content")
async def get_content(path: str = Query(...)):
    """Legacy v1 endpoint for fetching file content."""
    try:
        content = workspace.read(path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"File not found: {path}")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"path": path, "content": content}


@router.post("/api/workspace/search")
async def search(req: SearchRequest):
    """New v2 endpoint for searching file contents."""
    try:
        results = workspace.search_files(req.query)
        return {"query": req.query, "results": results}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
