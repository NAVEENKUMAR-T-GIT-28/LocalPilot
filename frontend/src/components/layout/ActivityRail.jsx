import { useStore } from "../../store/useStore"
import { ConnectionDot } from "../ui/ConnectionDot"
import { Badge } from "../ui/Badge"
import { SectionLabel } from "../ui/Primitives"
import { timeAgo } from "../../lib/utils"
import { taskTone, taskLabel } from "../../lib/task"

// Right rail: always-visible live system state, entirely store-driven.
export function ActivityRail() {
  const connection = useStore((s) => s.connection)
  const task = useStore((s) => s.task)
  const steps = useStore((s) => s.steps)
  const pending = useStore((s) => s.pending)
  const logs = useStore((s) => s.logs)
  const settings = useStore((s) => s.settings)

  const maxSteps = settings?.max_steps_per_task
  const lastLog = logs && logs.length ? logs[logs.length - 1] : null
  const pct =
    maxSteps && maxSteps > 0
      ? Math.min(100, Math.round((steps.length / maxSteps) * 100))
      : 0

  return (
    <aside className="hidden w-60 shrink-0 flex-col overflow-y-auto scroll-thin border-l border-line bg-surface p-4 xl:flex">
      <SectionLabel className="mb-4">Activity</SectionLabel>

      <div className="space-y-4 text-sm">
        <Row label="Connection">
          <ConnectionDot status={connection} />
        </Row>

        <Divider />

        <Row label="Current Task">
          {task ? (
            <div className="space-y-1.5">
              <Badge tone={taskTone(task.status)}>{taskLabel(task.status)}</Badge>
              <p className="line-clamp-2 text-xs text-text-secondary">
                {task.user_request}
              </p>
            </div>
          ) : (
            <span className="text-xs text-text-muted">No active task</span>
          )}
        </Row>

        <Divider />

        <Row label="Step Progress">
          <div className="space-y-1.5">
            <span className="font-mono text-xs text-text-primary">
              {steps.length} / {maxSteps ?? "—"}
            </span>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="h-full rounded-full bg-accent transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </Row>

        <Divider />

        <Row label="Pending">
          <span className="font-mono text-sm text-text-primary">{pending.length}</span>
        </Row>

        <Divider />

        <Row label="Last Update">
          <span className="text-xs text-text-secondary">
            {lastLog ? timeAgo(lastLog.timestamp) : "—"}
          </span>
        </Row>

        <Divider />

        <Row label="Workspace">
          <span className="block truncate font-mono text-xs text-text-secondary">
            {settings?.workspace_dir || "—"}
          </span>
        </Row>

        <Divider />

        <Row label="Model">
          <span className="block truncate font-mono text-xs text-text-secondary">
            {settings?.llm_model || "—"}
          </span>
        </Row>
      </div>
    </aside>
  )
}

function Row({ label, children }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-text-muted">
        {label}
      </p>
      {children}
    </div>
  )
}

function Divider() {
  return <div className="h-px w-full bg-line" />
}
