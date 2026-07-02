import { useState } from "react"
import { AlertOctagon, AlertTriangle, ChevronDown, ChevronRight, Wrench } from "lucide-react"
import { cx } from "../../../lib/utils"

export function ErrorCard({ message }) {
  const [expanded, setExpanded] = useState(false)
  
  const isToolError = message.errorType === "tool"
  const title = isToolError ? `${message.tool} failed` : "System Error"
  
  return (
    <div className="flex justify-start my-4">
      <div className={cx(
        "w-full max-w-2xl rounded-xl border bg-elevated shadow-sm overflow-hidden",
        isToolError ? "border-warning/50" : "border-danger/50"
      )}>
        {/* Header */}
        <button 
          onClick={() => setExpanded(!expanded)}
          className="flex w-full items-center justify-between p-3 hover:bg-surface transition-colors text-left border-b border-transparent"
        >
          <div className="flex items-center gap-3">
            <div className={cx(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
              isToolError ? "bg-warning/10 text-warning" : "bg-danger/10 text-danger"
            )}>
              {isToolError ? <Wrench className="h-4 w-4" /> : <AlertOctagon className="h-4 w-4" />}
            </div>
            
            <div>
              <div className="text-sm font-semibold text-text-primary">
                {title}
              </div>
              <div className="mt-0.5 text-xs text-text-muted truncate max-w-sm">
                {message.error || "An unexpected error occurred."}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2 text-text-muted">
            <span className="text-[11px] uppercase tracking-wider font-medium opacity-60">Details</span>
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </div>
        </button>
        
        {/* Expanded Details */}
        {expanded && (
          <div className="border-t border-line bg-surface p-4 text-sm space-y-4">
            <div>
              <span className="text-xs font-semibold uppercase text-text-muted tracking-wider mb-1 block">Error Trace</span>
              <pre className={cx(
                "rounded p-3 overflow-x-auto text-xs font-mono whitespace-pre-wrap border",
                isToolError ? "bg-warning/5 border-warning/20 text-warning" : "bg-danger/5 border-danger/20 text-danger"
              )}>
                {message.error || "No detailed stack trace available."}
              </pre>
            </div>
            
            {isToolError && message.arguments && Object.keys(message.arguments).length > 0 && (
              <div>
                <span className="text-xs font-semibold uppercase text-text-muted tracking-wider mb-1 block">Attempted Arguments</span>
                <pre className="bg-bg border border-line rounded p-2 overflow-x-auto text-xs text-text-primary font-mono whitespace-pre-wrap">
                  {JSON.stringify(message.arguments, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 text-xs text-text-secondary opacity-70">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>
                {isToolError 
                  ? "The agent will typically attempt to recover or try an alternative approach." 
                  : "This error disrupted the execution flow. You may need to start a new task."}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
