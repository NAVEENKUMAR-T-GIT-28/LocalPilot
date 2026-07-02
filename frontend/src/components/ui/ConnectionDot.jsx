import { cx } from "../../lib/utils"

// Connection indicator driven solely by store.connection.
const CONFIG = {
  connected: { dot: "bg-success", label: "Connected", pulse: false },
  connecting: { dot: "bg-accent", label: "Connecting", pulse: true },
  disconnected: { dot: "bg-text-muted", label: "Disconnected", pulse: false },
}

export function ConnectionDot({ status, showLabel = true, className }) {
  const cfg = CONFIG[status] || CONFIG.disconnected
  return (
    <span role="status" aria-live="polite" className={cx("inline-flex items-center gap-2", className)}>
      <span className="relative flex h-2 w-2">
        {cfg.pulse ? (
          <span
            className={cx(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
              cfg.dot
            )}
          />
        ) : null}
        <span className={cx("relative inline-flex h-2 w-2 rounded-full", cfg.dot)} />
      </span>
      {showLabel ? (
        <span className="text-xs font-medium text-text-secondary">{cfg.label}</span>
      ) : null}
    </span>
  )
}
