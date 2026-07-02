import { Brain, ArrowRight } from "lucide-react"

export function PlannerCard({ message }) {
  return (
    <div className="flex justify-start">
      <div className="w-full max-w-2xl rounded-xl border border-line bg-elevated/50 p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-3 border-b border-line pb-2">
          <Brain className="h-4 w-4 text-accent" />
          <span className="text-sm font-medium text-text-primary">Planner Decision</span>
        </div>
        
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-text-muted">Action:</span>
            <span className="flex items-center gap-1.5 font-mono text-accent bg-accent/10 px-2 py-0.5 rounded">
              {message.action}
            </span>
          </div>
          
          <div className="text-sm text-text-secondary leading-relaxed">
            <span className="text-text-muted mr-2">Reason:</span>
            {message.reason}
          </div>
        </div>
      </div>
    </div>
  )
}
