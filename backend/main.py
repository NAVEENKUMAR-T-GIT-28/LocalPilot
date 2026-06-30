"""
SecureFlow backend entrypoint.

uvicorn main:app --reload --port 8000
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

import config
import ws
from routers import approvals, chat, health, logs, rules, settings, workspace

app = FastAPI(title="SecureFlow", version="1.0.0")

# Local-only tool: the frontend dev server runs on a different port, so we
# need CORS, but there's no need for anything beyond "allow my own
# frontend during local development."
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router)
app.include_router(approvals.router)
app.include_router(workspace.router)
app.include_router(settings.router)
app.include_router(rules.router)
app.include_router(logs.router)
app.include_router(health.router)


@app.on_event("startup")
async def on_startup():
    config.init()


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws.connect(websocket)
    try:
        while True:
            # Push-only channel — we still need to await something so the
            # connection stays open and disconnects are detected.
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws.disconnect(websocket)
