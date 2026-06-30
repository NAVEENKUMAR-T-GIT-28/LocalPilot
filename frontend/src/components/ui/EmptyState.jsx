import { Inbox } from "lucide-react"

// Centered empty state used wherever the backend returned no data.
export function EmptyState({ icon: Icon = Inbox, message, hint }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center text-text-secondary">
      <Icon className="mb-3 h-8 w-8 opacity-40" />
      <p className="text-sm font-medium">{message}</p>
      {hint ? <p className="mt-1 text-xs text-text-muted">{hint}</p> : null}
    </div>
  )
}
