import { useStore } from "../../store/useStore"
import { ConnectionDot } from "../ui/ConnectionDot"
import { Badge } from "../ui/Badge"
import { CollapsibleSection } from "./CollapsibleSection"

export function ActivityRail() {
  const connection = useStore((s) => s.connection)
  const task = useStore((s) => s.task)
  const steps = useStore((s) => s.steps)
  const pending = useStore((s) => s.pending)
  const settings = useStore((s) => s.settings)
  
  // Note: we can map the most recent liveEvent from the store if needed.
  const activeConversationId = useStore((s) => s.activeConversationId)
  const liveEvents = useStore((s) => s.liveEvents[activeConversationId]) || []
  const lastEvent = liveEvents[liveEvents.length - 1]

  const maxSteps = settings?.max_steps_per_task
  const pct =
    maxSteps && maxSteps > 0
      ? Math.min(100, Math.round((steps.length / maxSteps) * 100))
      : 0

  return (
    <aside className="flex w-64 shrink-0 flex-col overflow-y-auto scroll-thin border-l border-line bg-surface p-4">
      <CollapsibleSection title="System">
        <div className="flex items-center justify-between text-sm">
          <span className="text-text-muted">Connection</span>
          <ConnectionDot status={connection} />
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-text-muted">Health</span>
          <span className="text-success text-xs font-medium">Optimal</span>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Workspace">
        <div className="flex items-center justify-between text-sm">
          <span className="text-text-muted">Active Model</span>
          <span className="font-mono text-[10px] bg-bg border border-line px-1.5 py-0.5 rounded">
            {settings?.llm_model || "unknown"}
          </span>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Task Status" defaultOpen={task?.status === "running"}>
        <div className="flex items-center justify-between text-sm mb-2">
          <span className="text-text-muted">Status</span>
          <Badge
            variant={
              task?.status === "running"
                ? "warning"
                : task?.status === "completed"
                ? "success"
                : task?.status === "failed"
                ? "danger"
                : "default"
            }
            className="capitalize"
          >
            {task?.status || "Idle"}
          </Badge>
        </div>

        {task?.status === "running" && (
          <div className="mt-4 space-y-2">
            <div className="flex justify-between text-xs text-text-muted mb-1">
              <span>Progress</span>
              <span>
                {steps.length} / {maxSteps || "?"}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
              <div
                className="h-full bg-accent transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </CollapsibleSection>

      <CollapsibleSection title="Human Review" defaultOpen={pending.length > 0}>
        <div className="flex items-center justify-between text-sm">
          <span className="text-text-muted">Pending Approvals</span>
          {pending.length > 0 ? (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-warning text-[10px] font-bold text-warning-fg">
              {pending.length}
            </span>
          ) : (
            <span className="text-xs text-text-muted">None</span>
          )}
        </div>
      </CollapsibleSection>
      
      <CollapsibleSection title="Recent Event">
        {lastEvent ? (
          <div className="text-xs text-text-secondary bg-bg p-2 rounded border border-line break-words">
            <span className="font-medium text-text-primary capitalize block mb-0.5">
              {lastEvent.type}
            </span>
            {lastEvent.tool || lastEvent.action || lastEvent.event || "Event recorded"}
          </div>
        ) : (
          <div className="text-xs text-text-muted">No recent events in this session.</div>
        )}
      </CollapsibleSection>
    </aside>
  )
}
