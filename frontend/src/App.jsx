import { useState } from "react"
import { useBootstrap } from "./hooks/useBootstrap"
import { useWebSocket } from "./hooks/useWebSocket"
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts"
import { useMediaQuery } from "./hooks/useMediaQuery"
import { useStore } from "./store/useStore"
import { Header } from "./components/layout/Header"
import { Sidebar } from "./components/layout/Sidebar"
import { ActivityRail } from "./components/layout/ActivityRail"
import { CommandPalette } from "./components/ui/CommandPalette"
import { ToastContainer } from "./components/ui/Toast"
import { Dashboard } from "./components/pages/Dashboard"
import { Agent } from "./components/pages/Agent"
import { Workspace } from "./components/pages/Workspace"
import { Approvals } from "./components/pages/Approvals"
import { AuditLog } from "./components/pages/AuditLog"
import { FirewallRules } from "./components/pages/FirewallRules"
import { Settings } from "./components/pages/Settings"

const PAGES = {
  overview: Dashboard,
  agent: Agent,
  workspace: Workspace,
  approvals: Approvals,
  logs: AuditLog,
  rules: FirewallRules,
  settings: Settings,
}

export default function App() {
  const { loading, error } = useBootstrap()
  useWebSocket()

  const activeTab = useStore((s) => s.activeTab)
  const Page = PAGES[activeTab] || Dashboard

  const isTablet = useMediaQuery("(max-width: 1024px)")

  const [searchOpen, setSearchOpen] = useState(false)

  useKeyboardShortcuts({ onSearch: () => setSearchOpen(true) })

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg text-text-primary">
      <Header onSearch={() => setSearchOpen(true)} />

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar — uses its own internal expand/collapse toggle */}
        <Sidebar />

        {/* Main content */}
        <main className="flex-1 overflow-y-auto scroll-thin p-5 lg:p-6">
          <div className="mx-auto max-w-5xl animate-fade-in h-full">
            <Page bootLoading={loading} bootError={error} />
          </div>
        </main>

        {/* Activity Rail — hidden on tablet/mobile */}
        {!isTablet && <ActivityRail />}
      </div>

      {/* Global Command Palette */}
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Global Toast Notifications */}
      <ToastContainer />
    </div>
  )
}
