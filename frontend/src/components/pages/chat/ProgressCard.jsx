import { useStore } from "../../../store/useStore"
import { Activity, Clock } from "lucide-react"

export function ProgressCard() {
  const task = useStore((s) => s.task)
  const steps = useStore((s) => s.steps)
  const settings = useStore((s) => s.settings)
  
  if (!task || task.status !== "running") return null
  
  const currentStep = steps.length
  const totalSteps = settings?.max_steps_per_task || 10
  const progressPercent = Math.min(100, Math.round((currentStep / totalSteps) * 100))
  
  const lastStep = steps[steps.length - 1]
  const currentTool = lastStep ? (lastStep.action || "thinking") : "initializing"

  return (
    <div className="flex justify-start">
      <div className="w-full max-w-2xl rounded-xl border border-line bg-elevated shadow-sm overflow-hidden p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-accent animate-pulse" />
            <span className="text-sm font-semibold text-text-primary uppercase tracking-wider">
              Running
            </span>
          </div>
          <div className="text-xs font-mono text-text-muted flex items-center gap-1">
            Step {currentStep} / {totalSteps}
          </div>
        </div>
        
        {/* Progress Bar */}
        <div className="h-2 w-full bg-surface rounded-full overflow-hidden mb-3">
          <div 
            className="h-full bg-accent transition-all duration-300 ease-in-out" 
            style={{ width: `${progressPercent}%` }} 
          />
        </div>
        
        <div className="flex items-center justify-between text-xs text-text-secondary">
          <div className="flex items-center gap-1.5 capitalize">
            <span className="text-text-muted">Current Tool:</span> 
            <span className="font-mono text-text-primary">{currentTool}</span>
          </div>
          <div className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-text-muted" />
            <span>Active</span>
          </div>
        </div>
      </div>
    </div>
  )
}
