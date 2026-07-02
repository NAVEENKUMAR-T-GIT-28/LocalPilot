import { PanelLeftClose, PanelLeftOpen } from "lucide-react"
import { useStore } from "../../store/useStore"
import { NAV_ITEMS } from "../../lib/nav"
import { ConnectionDot } from "../ui/ConnectionDot"
import { cx } from "../../lib/utils"

// Left navigation. Active item gets an accent left-border + tint.
// The Approvals badge reads store.pending.length and is hidden at 0.
export function Sidebar() {
  const activeTab = useStore((s) => s.activeTab)
  const setActiveTab = useStore((s) => s.setActiveTab)
  const expanded = useStore((s) => s.sidebarExpanded)
  const toggleSidebar = useStore((s) => s.toggleSidebar)
  const pendingCount = useStore((s) => s.pending.length)
  const connection = useStore((s) => s.connection)
  const model = useStore((s) => s.settings?.llm_model)

  return (
    <aside
      className={cx(
        "flex shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200",
        expanded ? "w-52" : "w-14"
      )}
    >
      <nav className="flex-1 space-y-1 p-2.5">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id
          const Icon = item.icon
          const showBadge = item.badge === "pending" && pendingCount > 0
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              title={!expanded ? item.label : undefined}
              className={cx(
                "group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-accent/12 text-accent"
                  : "text-text-secondary hover:bg-elevated hover:text-text-primary"
              )}
            >
              {active ? (
                <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-accent" />
              ) : null}
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {expanded ? <span className="truncate">{item.label}</span> : null}
              {showBadge ? (
                <span
                  className={cx(
                    "ml-auto min-w-[20px] rounded-full bg-warning px-1.5 py-0.5 text-center text-[11px] font-bold text-black",
                    !expanded && "absolute right-1 top-1 ml-0 px-1 py-0"
                  )}
                >
                  {pendingCount}
                </span>
              ) : null}
            </button>
          )
        })}
      </nav>

      <div className="space-y-2 border-t border-line p-3">
        <ConnectionDot status={connection} showLabel={expanded} />
        {expanded ? (
          <p className="truncate font-mono text-xs text-text-muted">{model || "—"}</p>
        ) : null}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-text-secondary transition-colors hover:bg-elevated hover:text-text-primary"
        >
          {expanded ? (
            <>
              <PanelLeftClose className="h-4 w-4" /> Collapse
            </>
          ) : (
            <PanelLeftOpen className="h-4 w-4" />
          )}
        </button>
      </div>
    </aside>
  )
}
