"""
Minimal WebSocket fan-out. One endpoint (/ws), push-only — the frontend
never needs to send anything over it, just listen. Connections live in
state.ws_connections; this module just owns connect/disconnect/broadcast.
"""

import json

from fastapi import WebSocket

import state


async def connect(websocket: WebSocket) -> None:
    await websocket.accept()
    state.ws_connections.add(websocket)


def disconnect(websocket: WebSocket) -> None:
    state.ws_connections.discard(websocket)


async def broadcast(event_type: str, payload) -> None:
    message = json.dumps({"type": event_type, "payload": payload})
    dead = []
    for ws_conn in list(state.ws_connections):
        try:
            await ws_conn.send_text(message)
        except Exception:
            dead.append(ws_conn)
    for d in dead:
        state.ws_connections.discard(d)