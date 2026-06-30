import { Shield, Sun, Moon, Cpu, FolderGit2 } from "lucide-react"
import { useStore } from "../../store/useStore"
import { ConnectionDot } from "../ui/ConnectionDot"
import { cx } from "../../lib/utils"

// Fixed top bar: brand + workspace + model + connection + theme toggle.
// Workspace and model come straight from store.settings; connection from
// store.connection. Missing values render an em dash, never a fake value.
export function Header() {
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
