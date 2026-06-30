import { useEffect, useRef } from "react"
import { WS_URL } from "../lib/api"
import { useStore } from "../store/useStore"

// Opens a single WebSocket connection for the lifetime of the app and maps
// backend events onto the store. Reconnects with exponential backoff. The
// channel is push-only — we never send anything to the server.
export function useWebSocket() {
  const wsRef = useRef(null)
  const retryRef = useRef(0)
  const timerRef = useRef(null)
  const closedByUs = useRef(false)

  useEffect(() => {
    const store = useStore.getState()
    closedByUs.current = false

    const connect = () => {
      store.setConnection(retryRef.current === 0 ? "connecting" : "connecting")
      let socket
      try {
        socket = new WebSocket(WS_URL)
      } catch {
        scheduleReconnect()
        return
      }
      wsRef.current = socket

      socket.onopen = () => {
        retryRef.current = 0
        useStore.getState().setConnection("connected")
      }

      socket.onmessage = (event) => {
        let msg
        try {
          msg = JSON.parse(event.data)
        } catch {
          return
        }
        const { type, payload } = msg || {}
        const s = useStore.getState()
        switch (type) {
          case "step":
            s.addStep(payload)
            break
          case "pending_updated":
            s.setPending(payload)
            break
          case "files_updated":
            s.setFilesTree(payload)
            break
          case "task_status":
            s.setTask(payload)
            break
          default:
            // Ignore unknown event types — never invent behavior.
            break
        }
      }

      socket.onclose = () => {
        useStore.getState().setConnection("disconnected")
        if (!closedByUs.current) scheduleReconnect()
      }

      socket.onerror = () => {
        try {
          socket.close()
        } catch {
          // closing a failed socket can throw — safe to ignore
        }
      }
    }

    const scheduleReconnect = () => {
      useStore.getState().setConnection("connecting")
      const delay = Math.min(1000 * 2 ** retryRef.current, 30000)
      retryRef.current += 1
      timerRef.current = setTimeout(connect, delay)
    }

    connect()

    return () => {
      closedByUs.current = true
      if (timerRef.current) clearTimeout(timerRef.current)
      if (wsRef.current) {
        try {
          wsRef.current.close()
        } catch {
          // ignore
        }
      }
    }
  }, [])
}
