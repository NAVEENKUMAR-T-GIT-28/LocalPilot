import { cx } from "../../lib/utils"

// Decision/status pill. `tone` maps to the semantic color tokens so both
// themes render correctly.
const TONES = {
  success: "bg-success/15 text-success border-success/30",
  warning: "bg-warning/15 text-warning border-warning/30",
  danger: "bg-danger/15 text-danger border-danger/30",
  accent: "bg-accent/15 text-accent border-accent/30",
  neutral:
    "bg-elevated text-text-secondary border-line",
}

export function Badge({ tone = "neutral", children, className, icon: Icon }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none",
        TONES[tone] || TONES.neutral,
        className
      )}
    >
      {Icon ? <Icon className="h-3 w-3" /> : null}
      {children}
    </span>
  )
}

// Maps a backend decision string onto a tone + label.
export function decisionTone(decision) {
  switch (decision) {
    case "allow":
      return "success"
    case "pending":
      return "warning"
    case "block":
      return "danger"
    case "error":
      return "danger"
    default:
      return "neutral"
  }
}
