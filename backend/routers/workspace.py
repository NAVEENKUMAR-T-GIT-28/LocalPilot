"""
Workspace router. Exposes file tree, content, and search.
"""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

import workspace

router = APIRouter(tags=["workspace"])

class SearchRequest(BaseModel):
    query: str

@router.get("/api/workspace/tree")
async def get_tree():
    """Frozen v2 endpoint for fetching the file tree."""
    return {"tree": workspace.list_files()}


@router.get("/api/workspace/content")
async def get_content(path: str = Query(...)):
    """Frozen v2 endpoint for fetching file content."""
    try:
        content = workspace.read_file(path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"File not found: {path}")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"path": path, "content": content}


@router.post("/api/workspace/search")
async def search(req: SearchRequest):
    """New v2 endpoint for searching file contents."""
    try:
        raw = workspace.search_files(req.query)
        # Normalise to the {file, line, text} shape the frontend expects.
        results = [
            {
                "file": r["path"],
                "line": 0,
                "text": r.get("snippet") or r["path"],
            }
            for r in raw
        ]
        return {"query": req.query, "results": results}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
