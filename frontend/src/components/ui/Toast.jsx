import { useEffect } from "react"
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react"
import { useStore } from "../../store/useStore"
import { cx } from "../../lib/utils"

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
}

const STYLES = {
  success: "bg-success/15 border-success/30 text-success",
  error: "bg-danger/15 border-danger/30 text-danger",
  info: "bg-accent/15 border-accent/30 text-accent",
}

export function Toast({ id, message, variant }) {
  const removeToast = useStore((s) => s.removeToast)
  const Icon = ICONS[variant] || ICONS.info

  useEffect(() => {
    const timer = setTimeout(() => {
      removeToast(id)
    }, 4000)
    return () => clearTimeout(timer)
  }, [id, removeToast])

  return (
    <div
      role="alert"
      aria-live="polite"
      className={cx(
        "pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border p-3.5 shadow-lg backdrop-blur-md transition-all animate-in slide-in-from-bottom-5 fade-in duration-200",
        STYLES[variant] || STYLES.info
      )}
    >
      <Icon className="h-5 w-5 shrink-0" />
      <p className="flex-1 text-sm font-medium">{message}</p>
      <button
        onClick={() => removeToast(id)}
        aria-label="Close notification"
        className="shrink-0 rounded-lg p-1 opacity-70 transition-opacity hover:bg-black/10 hover:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

export function ToastContainer() {
  const toasts = useStore((s) => s.toasts)

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <Toast key={toast.id} {...toast} />
      ))}
    </div>
  )
}
