import { Activity, Check, X, RefreshCw, Info } from "lucide-react"

export function SystemCard({ message }) {
  const getIcon = () => {
    switch (message.event) {
      case "task_started": return <Activity className="h-3 w-3 text-accent" />
      case "task_completed": return <Check className="h-3 w-3 text-success" />
      case "task_failed":
      case "task_cancelled": return <X className="h-3 w-3 text-danger" />
      case "workspace_updated": return <RefreshCw className="h-3 w-3 text-text-muted" />
      default: return <Info className="h-3 w-3 text-text-muted" />
    }
  }

  const getLabel = () => {
    switch (message.event) {
      case "task_started": return "Task started"
      case "task_completed": return "Task completed successfully"
      case "task_cancelled": return "Task cancelled by user"
      case "workspace_updated": return "Workspace synchronized"
      default: return message.event?.replace(/_/g, ' ') || "System event"
    }
  }

  return (
    <div className="flex justify-center my-4">
      <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-line text-xs text-text-secondary shadow-sm">
        {getIcon()}
        <span className="font-medium capitalize">{getLabel()}</span>
        {message.timestamp && (
          <span className="opacity-50 ml-1">
            • {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>
    </div>
  )
}
