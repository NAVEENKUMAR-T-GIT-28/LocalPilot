import { useEffect } from "react"
import { useStore } from "../store/useStore"

// Global keyboard shortcuts hook — mounted once at the App level.
export function useKeyboardShortcuts({ onSearch, onFocusComposer }) {
  const toggleSidebar = useStore((s) => s.toggleSidebar)

  useEffect(() => {
    const handler = (e) => {
      const mod = e.metaKey || e.ctrlKey

      // Cmd/Ctrl + K — Open workspace search
      if (mod && e.key === "k") {
        e.preventDefault()
        onSearch?.()
        return
      }

      // Cmd/Ctrl + B — Toggle sidebar
      if (mod && e.key === "b") {
        e.preventDefault()
        toggleSidebar()
        return
      }

      // Cmd/Ctrl + L — Focus chat composer
      if (mod && e.key === "l") {
        e.preventDefault()
        onFocusComposer?.()
        return
      }

      // Cmd/Ctrl + / — Show shortcut help
      if (mod && e.key === "/") {
        e.preventDefault()
        useStore.getState().addToast("Shortcuts: Cmd+K (Search), Cmd+B (Sidebar), Cmd+E (Workspace)", "info")
        return
      }

      // Cmd/Ctrl + Shift + E — Navigate to Workspace tab
      if (mod && e.shiftKey && e.key === "E") {
        e.preventDefault()
        useStore.getState().setActiveTab("workspace")
        return
      }
    }

    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [toggleSidebar, onSearch, onFocusComposer])
}
