"""
WebSocket Connection Manager and Broadcaster.

Passive broadcaster that manages active connections using `state.connection_manager`
and broadcasts structured events. It contains NO business logic.
"""

import asyncio
import json
import logging
from datetime import datetime, timezone

from fastapi import WebSocket

import state

logger = logging.getLogger(__name__)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


async def connect(websocket: WebSocket) -> None:
    await websocket.accept()
    state.connection_manager.add(websocket)
    n = len(state.connection_manager.connections)
    logger.info("[WS] client connected — total clients: %d", n)
    await broadcast_event("connection_status", {"status": "connected"})


def disconnect(websocket: WebSocket) -> None:
    state.connection_manager.remove(websocket)
    # We use asyncio.create_task here because disconnect is often called from synchronous except blocks
    # or where we don't await. We want to fire and forget.
    try:
        asyncio.get_running_loop().create_task(
            broadcast_event("connection_status", {"status": "disconnected"})
        )
    except RuntimeError:
        pass


async def broadcast_event(event_type: str, payload: dict) -> None:
    """Broadcasts a structured event to all connected clients."""
    n = len(state.connection_manager.connections)
    logger.info(
        "[WS] Broadcast: event=%s clients=%d payload=%s",
        event_type, n, payload
    )
    # Ensure it follows the required wrapper schema
    message = json.dumps({
        "type": event_type,
        "timestamp": _now(),
        "payload": payload
    })
    
    dead = []
    for ws_conn in list(state.connection_manager.connections):
        lock = state.connection_manager.locks.get(ws_conn)
        if lock is None:
            continue
        try:
            async with lock:
                await ws_conn.send_text(message)
        except Exception as exc:
            logger.warning("[WS] send failed, dropping client: %s", repr(exc))
            dead.append(ws_conn)
            
    for d in dead:
        state.connection_manager.remove(d)


async def broadcast(event_type: str, payload) -> None:
    """Legacy v1 broadcast alias for backward compatibility.
    It does not wrap the payload in the new structured event envelope.
    """
    message = json.dumps({"type": event_type, "payload": payload})
    dead = []
    for ws_conn in list(state.connection_manager.connections):
        lock = state.connection_manager.locks.get(ws_conn)
        if lock is None:
            continue
        try:
            async with lock:
                await ws_conn.send_text(message)
        except Exception as exc:
            logger.warning("[WS] send failed, dropping client: %s", repr(exc))
            dead.append(ws_conn)
            
    for d in dead:
        state.connection_manager.remove(d)