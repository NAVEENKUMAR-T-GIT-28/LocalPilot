import { useEffect, useRef } from "react"
import { WS_URL } from "../lib/api"
import { WS_EVENTS, MESSAGE_TYPES } from "../lib/constants"
import { useStore } from "../store/useStore"
import { auditService } from "../services/auditService"
import { workspaceService } from "../services/workspaceService"

// Opens a single WebSocket connection for the lifetime of the app and maps
// backend events onto the store. Reconnects with exponential backoff. The
// channel is push-only — we never send anything to the server.
export function useWebSocket() {
  const wsRef = useRef(null)
  const retryRef = useRef(0)
  const timerRef = useRef(null)

  useEffect(() => {
    const store = useStore.getState()
    let isClosed = false

    const connect = () => {
      console.log("[WS] CONNECTING")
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
        console.log("[WS] CONNECTED")
      }

      socket.onmessage = (event) => {
        let msg
        try {
          msg = JSON.parse(event.data)
        } catch {
          return
        }
        const { type, payload } = msg || {}
        console.log(`[WS] RECEIVED EVENT: type=${type}`, payload)
        const s = useStore.getState()
        switch (type) {
          case WS_EVENTS.CONNECTION_STATUS:
            // Handled mostly by onopen/onclose, but can be updated here
            if (payload.status) s.setConnection(payload.status)
            break
          case WS_EVENTS.STEP:
            s.addStep(payload)
            break
          case WS_EVENTS.PENDING_UPDATED:
            s.setPending(payload)
            break
          case WS_EVENTS.FILES_UPDATED:
            s.setFilesTree(payload)
            break
          case WS_EVENTS.WORKSPACE_UPDATED:
            // Backend sends a flat array of paths; re-fetch via API so the
            // store gets the same flat-array shape that buildFileTree() expects.
            workspaceService.getFiles().then((d) => {
              useStore.getState().setFilesTree(d?.tree ?? [])
            }).catch(() => {})
            {
              const cid = useStore.getState().activeConversationId
              if (cid) {
                s.addLiveEvent(cid, {
                  id: crypto.randomUUID(),
                  type: MESSAGE_TYPES.SYSTEM,
                  timestamp: new Date().toISOString(),
                  event: type
                })
              }
            }
            break
          case WS_EVENTS.TASK_STATUS:
            s.setTask(payload)
            break
          case WS_EVENTS.FILE_CHANGED:
            if (payload.path && s.files.selectedPath === payload.path) {
              // Incremental re-fetch of open file
              workspaceService.getFileContent(payload.path).then((res) => {
                s.setFileContent(res.path, res.content)
              }).catch(() => {})
            }
            break
          case WS_EVENTS.FILE_DELETED:
            if (payload.path && s.files.selectedPath === payload.path) {
              s.setFileContent(payload.path, null)
            }
            break
          case WS_EVENTS.APPROVAL_CREATED: {
            const cid = useStore.getState().activeConversationId
            if (cid) {
              s.addLiveEvent(cid, {
                id: crypto.randomUUID(),
                type: MESSAGE_TYPES.APPROVAL,
                timestamp: new Date().toISOString(),
                check_id: payload.approval_id || payload.check_id,
                tool: payload.tool,
                arguments: payload.arguments,
              })
            }
            break
          }
          case WS_EVENTS.APPROVAL_RESOLVED: {
            const state = useStore.getState()
            // We must find which conversation owns this approval
            for (const [cid, events] of Object.entries(state.liveEvents)) {
              const target = events.find(e => e.type === MESSAGE_TYPES.APPROVAL && e.check_id === payload.approval_id)
              if (target) {
                s.updateLiveEvent(cid, target.id, {
                  status: payload.decision,
                  reason: payload.reason,
                  resolved_timestamp: new Date().toISOString()
                })
                break
              }
            }
            break
          }
          case WS_EVENTS.LOGS_UPDATED:
            // Payload is empty, re-fetch logs
            auditService.getLogs().then(s.setLogs).catch(() => {})
            break
          case WS_EVENTS.CONVERSATION_UPDATED:
            // payload now includes {conversation_id, messages, updated_at}
            // updateConversation merges into the conversations map.
            if (payload.conversation_id) {
              s.updateConversation(payload)
            }
            break
          case WS_EVENTS.PLANNER_DECISION:
            if (payload.conversation_id) {
              s.addLiveEvent(payload.conversation_id, {
                id: crypto.randomUUID(),
                type: MESSAGE_TYPES.PLANNER,
                timestamp: new Date().toISOString(),
                action: payload.action,
                reason: payload.reason,
                arguments: payload.arguments,
              })
            }
            break
          case WS_EVENTS.TOOL_STARTED:
            if (payload.conversation_id) {
              s.addLiveEvent(payload.conversation_id, {
                id: crypto.randomUUID(),
                type: MESSAGE_TYPES.TOOL,
                timestamp: new Date().toISOString(),
                status: "running",
                tool: payload.tool,
                arguments: payload.arguments,
              })
            }
            break
          case WS_EVENTS.TOOL_FINISHED: {
            // Note: The backend currently does not provide conversation_id in the tool_finished
            // event payload. We assume it belongs to the currently active conversation.
            const cid = useStore.getState().activeConversationId
            if (cid) {
              const events = useStore.getState().liveEvents[cid] || []
              // Find the most recent running tool event
              const runningTool = [...events].reverse().find(
                (e) => e.type === MESSAGE_TYPES.TOOL && e.status === "running"
              )
              if (runningTool) {
                if (payload.success) {
                  s.updateLiveEvent(cid, runningTool.id, {
                    status: "success",
                    output: payload.output,
                    finished_timestamp: new Date().toISOString(),
                  })
                } else {
                  s.updateLiveEvent(cid, runningTool.id, {
                    type: MESSAGE_TYPES.ERROR,
                    errorType: "tool",
                    status: "error",
                    error: payload.error,
                    finished_timestamp: new Date().toISOString(),
                  })
                }
              }
            }
            break
          }
          case WS_EVENTS.TASK_FAILED:
            if (payload.conversation_id) {
              s.addLiveEvent(payload.conversation_id, {
                id: crypto.randomUUID(),
                type: MESSAGE_TYPES.ERROR,
                errorType: "system",
                timestamp: new Date().toISOString(),
                error: payload.error
              })
            }
            break
          case WS_EVENTS.TASK_STARTED:
          case WS_EVENTS.TASK_COMPLETED:
          case WS_EVENTS.TASK_CANCELLED:
            if (payload.conversation_id) {
              s.addLiveEvent(payload.conversation_id, {
                id: crypto.randomUUID(),
                type: MESSAGE_TYPES.SYSTEM,
                timestamp: new Date().toISOString(),
                event: type,
                ...payload
              })
            }
            // Also natively updates overall task status
            break
          default:
            // Ignore unknown event types — never invent behavior.
            break
        }
      }

      socket.onclose = (e) => {
        console.log("[WS] DISCONNECTED", e.code, e.reason)
        useStore.getState().setConnection("disconnected")
        if (!isClosed) scheduleReconnect()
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
      console.log("[WS] RECONNECTING in progress...")
      useStore.getState().setConnection("connecting")
      const delay = Math.min(1000 * 2 ** retryRef.current, 30000)
      retryRef.current += 1
      timerRef.current = setTimeout(connect, delay)
    }

    connect()

    return () => {
      isClosed = true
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
