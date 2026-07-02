// Thin fetch wrappers around the SecureFlow FastAPI backend.
// The backend is the single source of truth — these helpers never invent
// or transform data, they just move it.

const host = window.location.hostname
export const API_BASE = `http://${host}:8000/api`
export const WS_URL = `ws://${host}:8000/ws`

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  })
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (body && body.detail) detail = body.detail
    } catch {
      // non-JSON error body — keep the generic message
    }
    throw new Error(detail)
  }
  if (res.status === 204) return null
  return res.json()
}

export const api = {
  // Settings
  getSettings: () => request("/settings"),
  updateSettings: (partial) =>
    request("/settings", { method: "PUT", body: JSON.stringify(partial) }),
  getModels: () => request("/settings/models"),

  // Rules
  getRules: () => request("/rules"),
  updateRules: (partial) =>
    request("/rules", { method: "PUT", body: JSON.stringify(partial) }),

  // Approvals
  getPending: () => request("/pending"),
  decide: (checkId, decision, reason = "") =>
    request(`/decide/${checkId}`, {
      method: "POST",
      body: JSON.stringify({ decision, reason }),
    }),

  // Logs
  getLogs: () => request("/logs"),
  clearLogs: () => request("/logs", { method: "DELETE" }),

  // Files
  getFiles: () => request("/workspace/tree"),
  getFileContent: (path) =>
    request(`/workspace/content?path=${encodeURIComponent(path)}`),

  // Chat / agent task (Legacy v1)
  startTask: (requestText) =>
    request("/chat/task", {
      method: "POST",
      body: JSON.stringify({ request: requestText }),
    }),
  stopTask: (taskId) =>
    request(`/chat/stop/${taskId}`, { method: "POST" }),
    
  // Chat (v2)
  sendMessage: (conversationId, messageText) =>
    request("/chat/message", {
      method: "POST",
      body: JSON.stringify({ conversation_id: conversationId, message: messageText }),
    }),
    
  // Search workspace (v2)
  searchWorkspace: (query) =>
    request("/workspace/search", {
      method: "POST",
      body: JSON.stringify({ query }),
    }),
    
  // Health
  getHealth: () => request("/health"),
}
