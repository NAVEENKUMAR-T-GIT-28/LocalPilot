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
  setFileContent: (selectedPath, content) =>
    set((s) => ({ files: { ...s.files, selectedPath, content } })),

  // ── Logs ──────────────────────────────────────────────
  logs: [],
  setLogs: (logs) => set({ logs: Array.isArray(logs) ? logs : [] }),

  // ── Settings / models ─────────────────────────────────
  settings: {},
  setSettings: (settings) => set({ settings: settings || {} }),
  availableModels: [],
  setAvailableModels: (availableModels) =>
    set({ availableModels: Array.isArray(availableModels) ? availableModels : [] }),
}))
