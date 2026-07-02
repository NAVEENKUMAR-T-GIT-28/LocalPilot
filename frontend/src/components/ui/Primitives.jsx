import { AlertCircle, Loader2 } from "lucide-react"
import { cx } from "../../lib/utils"

// A surface card used across pages.
export function Card({ className, children, ...rest }) {
  return (
    <div
      className={cx(
        "rounded-xl border border-line bg-surface",
        className
      )}
      {...rest}
    >
      {children}
    </div>
  )
}

// Section label: uppercase, tracked, muted.
export function SectionLabel({ children, className }) {
  return (
    <p
      className={cx(
        "text-xs font-semibold uppercase tracking-widest text-text-secondary",
        className
      )}
    >
      {children}
    </p>
  )
}

// Inline (non-blocking) error banner. Never uses alert().
export function ErrorBanner({ message, className }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className={cx(
        "flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger",
        className
      )}
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

// Primary / secondary / danger / ghost buttons.
const BTN = {
  primary:
    "bg-accent text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed",
  secondary:
    "bg-elevated text-text-primary border border-line hover:bg-hover disabled:opacity-40 disabled:cursor-not-allowed",
  danger:
    "bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25 disabled:opacity-40 disabled:cursor-not-allowed",
  success:
    "bg-success/15 text-success border border-success/30 hover:bg-success/25 disabled:opacity-40 disabled:cursor-not-allowed",
  ghost:
    "text-text-secondary hover:bg-elevated hover:text-text-primary disabled:opacity-40 disabled:cursor-not-allowed",
}

export function Button({
  variant = "primary",
  className,
  children,
  icon: Icon,
  loading,
  disabled,
  ...rest
}) {
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
        BTN[variant] || BTN.primary,
        className
      )}
      disabled={disabled || loading}
      aria-disabled={disabled || loading}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : Icon ? (
        <Icon className="h-4 w-4" />
      ) : null}
      {children}
    </button>
  )
}
