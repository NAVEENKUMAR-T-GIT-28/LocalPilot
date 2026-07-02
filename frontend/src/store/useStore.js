import { create } from "zustand"

// The single client-side store. Every value displayed in the UI lives here
// and is fed by REST responses or WebSocket events — components never fetch
// or hold their own copies of backend data.

const initialTheme = (() => {
  try {
    return localStorage.getItem("sf-theme") || "dark"
  } catch {
    return "dark"
  }
})()

export const useStore = create((set, get) => ({
  // ── UI ────────────────────────────────────────────────
  activeTab: "overview",
  theme: initialTheme,
  sidebarExpanded: true,

  setActiveTab: (activeTab) => set({ activeTab }),
  setSidebarExpanded: (val) => set({ sidebarExpanded: val }),
  toggleSidebar: () => set((s) => ({ sidebarExpanded: !s.sidebarExpanded })),
  setTheme: (theme) => {
    try {
      localStorage.setItem("sf-theme", theme)
    } catch {
      // ignore persistence failures
    }
    document.documentElement.classList.toggle("dark", theme === "dark")
    set({ theme })
  },
  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark"
    get().setTheme(next)
  },

  // ── Connection ────────────────────────────────────────
  connection: "connecting", // 'connected' | 'connecting' | 'disconnected'
  setConnection: (connection) => set({ connection }),

  // ── Task / agent ──────────────────────────────────────
  task: null, // { task_id, user_request, status } | null
  steps: [],
  setTask: (task) => set({ task }),
  addStep: (step) =>
    set((s) => ({ steps: [...s.steps, step] })),
  clearSteps: () => set({ steps: [] }),

  // ── Approvals ─────────────────────────────────────────
  pending: [],
  setPending: (pending) => set({ pending: Array.isArray(pending) ? pending : [] }),

  // ── Files ─────────────────────────────────────────────
  files: { tree: [], content: null, selectedPath: null },
  setFilesTree: (tree) =>
    set((s) => ({ files: { ...s.files, tree: Array.isArray(tree) ? tree : [] } })),
  setFilesSelectedPath: (selectedPath) =>
    set((s) => ({ files: { ...s.files, selectedPath } })),
  setFileContent: (selectedPath, content) =>
    set((s) => ({ files: { ...s.files, selectedPath, content } })),

  // ── Logs ──────────────────────────────────────────────
  logs: [],
  setLogs: (logs) => set({ logs: Array.isArray(logs) ? logs : [] }),
  addLog: (log) => set((s) => ({ logs: [...s.logs, log] })),
  
  // ── Health ────────────────────────────────────────────
  health: null,
  setHealth: (health) => set({ health }),

  // ── Settings / models ─────────────────────────────────
  settings: {},
  setSettings: (settings) => set({ settings: settings || {} }),
  availableModels: [],
  setAvailableModels: (availableModels) =>
    set({ availableModels: Array.isArray(availableModels) ? availableModels : [] }),
    
  // ── Conversations (v2 chat) ───────────────────────────
  conversations: {},
  activeConversationId: null,
  setActiveConversationId: (id) => set({ activeConversationId: id }),
  updateConversation: (payload) => 
    set((s) => ({
      conversations: {
        ...s.conversations,
        [payload.conversation_id]: {
          ...(s.conversations[payload.conversation_id] || {}),
          ...payload
        }
      }
    })),
    
  // ── Live Execution Events (Phase 3B) ──────────────────
  liveEvents: {}, // key: conversation_id, value: array of execution events
  addLiveEvent: (conversationId, event) =>
    set((s) => {
      const prev = s.liveEvents[conversationId] || []
      return {
        liveEvents: {
          ...s.liveEvents,
          [conversationId]: [...prev, event],
        },
      }
    }),
  updateLiveEvent: (conversationId, eventId, partialUpdate) =>
    set((s) => {
      const events = s.liveEvents[conversationId] || []
      return {
        liveEvents: {
          ...s.liveEvents,
          [conversationId]: events.map((e) =>
            e.id === eventId ? { ...e, ...partialUpdate } : e
          ),
        },
      }
    }),
    
  // ── Toasts (Phase 5) ──────────────────────────────────
  toasts: [],
  addToast: (message, variant = "info") =>
    set((s) => {
      const id = Date.now().toString() + Math.random().toString(36).slice(2)
      return { toasts: [...s.toasts, { id, message, variant }] }
    }),
  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))
