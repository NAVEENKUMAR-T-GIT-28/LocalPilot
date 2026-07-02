import { useState } from "react"
import { Wrench, ChevronDown, ChevronRight, CheckCircle2, XCircle, Loader2, Clock } from "lucide-react"
import { cx } from "../../../lib/utils"

export function ToolCard({ message }) {
  const [expanded, setExpanded] = useState(false)
  
  const isRunning = message.status === "running"
  const isSuccess = message.status === "success"
  const isError = message.status === "error"
  
  const start = message.timestamp ? new Date(message.timestamp) : null
  const end = message.finished_timestamp ? new Date(message.finished_timestamp) : null
  
  let duration = null
  if (start && end) {
    duration = ((end.getTime() - start.getTime()) / 1000).toFixed(1) + "s"
  }

  return (
    <div className="flex justify-start">
      <div className={cx(
        "w-full max-w-2xl rounded-xl border bg-elevated shadow-sm transition-colors overflow-hidden",
        isSuccess ? "border-success/30" : isError ? "border-danger/30" : "border-warning/30"
      )}>
        {/* Header (Clickable) */}
        <button 
          onClick={() => setExpanded(!expanded)}
          className="flex w-full items-center justify-between p-3 hover:bg-surface transition-colors text-left"
        >
          <div className="flex items-center gap-3">
            {isRunning ? (
              <Loader2 className="h-5 w-5 text-warning animate-spin" />
            ) : isSuccess ? (
              <CheckCircle2 className="h-5 w-5 text-success" />
            ) : (
              <XCircle className="h-5 w-5 text-danger" />
            )}
            
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-text-primary uppercase tracking-wider">{message.tool}</span>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-xs text-text-muted">
                {start && <span>Started: {start.toLocaleTimeString()}</span>}
                {end && <span>• Finished: {end.toLocaleTimeString()}</span>}
                {duration && (
                  <span className="flex items-center gap-1 font-mono">
                    <Clock className="h-3 w-3" /> {duration}
                  </span>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <span className={cx(
              "text-xs px-2 py-0.5 rounded-full font-medium uppercase tracking-wider",
              isRunning ? "bg-warning/10 text-warning" : 
              isSuccess ? "bg-success/10 text-success" : 
              "bg-danger/10 text-danger"
            )}>
              {message.status}
            </span>
            {expanded ? <ChevronDown className="h-4 w-4 text-text-muted" /> : <ChevronRight className="h-4 w-4 text-text-muted" />}
          </div>
        </button>
        
        {/* Expandable Body */}
        {expanded && (
          <div className="border-t border-line bg-surface p-4 text-sm space-y-4">
            {message.arguments && Object.keys(message.arguments).length > 0 && (
              <div>
                <span className="text-xs font-semibold uppercase text-text-muted tracking-wider mb-1 block">Arguments</span>
                <pre className="bg-bg border border-line rounded p-2 overflow-x-auto text-xs text-text-primary font-mono">
                  {JSON.stringify(message.arguments, null, 2)}
                </pre>
              </div>
            )}
            
            {message.output && (
              <div>
                <span className="text-xs font-semibold uppercase text-text-muted tracking-wider mb-1 block">Output</span>
                <pre className="bg-bg border border-line rounded p-2 overflow-x-auto text-xs text-text-primary font-mono whitespace-pre-wrap max-h-64 scroll-thin">
                  {message.output}
                </pre>
              </div>
            )}
            
            {message.error && (
              <div>
                <span className="text-xs font-semibold uppercase text-danger tracking-wider mb-1 block">Error</span>
                <pre className="bg-danger/10 border border-danger/20 rounded p-2 overflow-x-auto text-xs text-danger font-mono whitespace-pre-wrap">
                  {message.error}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
