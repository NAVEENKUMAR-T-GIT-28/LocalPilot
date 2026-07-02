import { Shield, Sun, Moon, Cpu, FolderGit2, Search } from "lucide-react"
import { useStore } from "../../store/useStore"
import { ConnectionDot } from "../ui/ConnectionDot"
import { cx } from "../../lib/utils"

export function Header({ onSearch }) {
  const settings = useStore((s) => s.settings)
  const connection = useStore((s) => s.connection)
  const theme = useStore((s) => s.theme)
  const toggleTheme = useStore((s) => s.toggleTheme)

  const workspace = settings?.workspace_dir
  const model = settings?.llm_model

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-surface px-4">
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white">
          <Shield className="h-4 w-4" />
        </div>
        <span className="text-sm font-semibold tracking-wide text-text-primary">
          SecureFlow
        </span>
      </div>

      <div className="hidden md:flex flex-1 max-w-xs mx-6">
        <button
          onClick={onSearch}
          className="flex w-full items-center gap-2 rounded-lg border border-line bg-bg px-3 py-1.5 text-xs text-text-muted hover:border-accent/50 hover:text-text-primary transition-colors"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 text-left">Search workspace...</span>
          <kbd className="hidden sm:flex items-center gap-0.5 text-[10px] bg-elevated border border-line rounded px-1 py-0.5">
            <span>⌘</span><span>K</span>
          </kbd>
        </button>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <Pill icon={FolderGit2} value={workspace} hide="sm" />
        <Pill icon={Cpu} value={model} />
        <ConnectionDot status={connection} className="hidden sm:inline-flex" />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-elevated text-text-secondary transition-colors hover:bg-hover hover:text-text-primary"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  )
}

function Pill({ icon: Icon, value, hide }) {
  return (
    <span
      className={cx(
        "items-center gap-1.5 rounded-md bg-elevated px-2 py-1 font-mono text-xs text-text-secondary",
        hide === "sm" ? "hidden md:inline-flex" : "inline-flex"
      )}
    >
      <Icon className="h-3.5 w-3.5 opacity-70" />
      <span className="max-w-[160px] truncate">{value || "—"}</span>
    </span>
  )
}
