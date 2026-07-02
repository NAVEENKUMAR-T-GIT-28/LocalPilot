import {
  LayoutDashboard,
  Activity,
  ListChecks,
  Clock,
  FolderGit2,
  Cpu,
  Plug,
  GitBranch,
} from "lucide-react"
import { useStore } from "../../store/useStore"
import { Card, SectionLabel } from "../ui/Primitives"
import { Badge, decisionTone } from "../ui/Badge"
import { Skeleton } from "../ui/Skeleton"
import { EmptyState } from "../ui/EmptyState"
import { PageHeader } from "../ui/PageHeader"
import { ConnectionDot } from "../ui/ConnectionDot"
import { taskTone, taskLabel } from "../../lib/task"
import { formatTime, cx } from "../../lib/utils"

// Overview snapshot. Every figure is read from the store; no charts or
// synthetic statistics.
export function Dashboard({ bootLoading }) {
  const settings = useStore((s) => s.settings)
  const task = useStore((s) => s.task)
  const steps = useStore((s) => s.steps)
  const pending = useStore((s) => s.pending)
  const logs = useStore((s) => s.logs)
  const connection = useStore((s) => s.connection)
  const health = useStore((s) => s.health)

  const maxSteps = settings?.max_steps_per_task
  const loadingSettings = bootLoading?.settings
  const recent = [...logs].slice(-5).reverse()

  return (
    <div>
      <PageHeader
        icon={LayoutDashboard}
        title="Dashboard"
        subtitle="Overview of your AI coding workspace"
      />

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Activity}
          label="Running Task"
          loading={loadingSettings}
          value={
            task?.status === "running" ? (
              <span className="text-success">Yes</span>
            ) : (
              <span className="text-text-muted">—</span>
            )
          }
          hint={task ? taskLabel(task.status) : "Idle"}
        />
        <StatCard
          icon={ListChecks}
          label="Current Step"
          loading={loadingSettings}
          value={
            <span className="font-mono">
              {steps.length}
              <span className="text-text-muted"> / {maxSteps ?? "—"}</span>
            </span>
          }
          hint="Steps executed"
        />
        <StatCard
          icon={Clock}
          label="Pending Approvals"
          value={
            <span className={pending.length ? "text-warning" : "text-text-muted"}>
              {pending.length}
            </span>
          }
          hint={pending.length ? "Waiting for review" : "All clear"}
        />
        <StatCard
          icon={FolderGit2}
          label="Workspace"
          loading={loadingSettings}
          value={
            <span className="truncate font-mono text-base">
              {settings?.workspace_dir || "—"}
            </span>
          }
          hint="Active workspace"
        />
      </div>

      {/* Current task */}
      <Card className="mt-4 p-5">
        <div className="mb-3 flex items-center justify-between">
          <SectionLabel>Current Task</SectionLabel>
          {task ? <Badge tone={taskTone(task.status)}>{taskLabel(task.status)}</Badge> : null}
        </div>
        {task ? (
          <div className="space-y-3">
            <p className="text-sm text-text-primary">{task.user_request}</p>
            <div>
              <div className="mb-1 flex justify-between text-xs text-text-secondary">
                <span>Progress</span>
                <span className="font-mono">
                  {steps.length} / {maxSteps ?? "—"} steps
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-500"
                  style={{
                    width: `${
                      maxSteps ? Math.min(100, (steps.length / maxSteps) * 100) : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          <p className="py-4 text-sm text-text-muted">
            No task is currently running. Start one from the Agent page.
          </p>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Recent activity */}
        <Card className="p-5 lg:col-span-2">
          <SectionLabel className="mb-3">Recent Activity</SectionLabel>
          {bootLoading?.logs ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <EmptyState message="No audit entries." />
          ) : (
            <div className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-text-muted">
                    <th className="pb-2 font-medium">Time</th>
                    <th className="pb-2 font-medium">Tool</th>
                    <th className="pb-2 font-medium">File</th>
                    <th className="pb-2 text-right font-medium">Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((log, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="py-2 font-mono text-xs text-text-secondary">
                        {formatTime(log.timestamp)}
                      </td>
                      <td className="py-2 font-mono text-xs text-text-primary">
                        {log.tool}
                      </td>
                      <td className="py-2 font-mono text-xs text-text-secondary">
                        <span className="block max-w-[160px] truncate">
                          {log.arguments?.filename || "—"}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        <Badge tone={decisionTone(log.decision)}>{log.decision}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* System status */}
        <Card className="p-5">
          <SectionLabel className="mb-3">System Status</SectionLabel>
          <div className="space-y-3 text-sm">
            <StatusRow icon={Plug} label="Connection">
              <ConnectionDot status={connection} />
            </StatusRow>
            <StatusRow icon={Activity} label="API Status">
              <span className="font-mono text-xs text-text-secondary">
                {health?.status || "—"} ({health?.version || "v2"})
              </span>
            </StatusRow>
            <StatusRow icon={GitBranch} label="Provider">
              <span className="font-mono text-xs text-text-secondary">
                {settings?.llm_provider || "—"}
              </span>
            </StatusRow>
            <StatusRow icon={Cpu} label="Model">
              <span className="font-mono text-xs text-text-secondary">
                {settings?.llm_model || "—"}
              </span>
            </StatusRow>
            <StatusRow icon={FolderGit2} label="Workspace">
              <span className="max-w-[120px] truncate font-mono text-xs text-text-secondary">
                {settings?.workspace_dir || "—"}
              </span>
            </StatusRow>
            <StatusRow icon={ListChecks} label="Max Steps">
              <span className="font-mono text-xs text-text-secondary">
                {settings?.max_steps_per_task ?? "—"}
              </span>
            </StatusRow>
          </div>
        </Card>
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value, hint, loading }) {
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center gap-2 text-text-secondary">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      {loading ? (
        <Skeleton className="h-7 w-20" />
      ) : (
        <div className="text-xl font-semibold text-text-primary">{value}</div>
      )}
      {hint ? <p className="mt-1 text-xs text-text-muted">{hint}</p> : null}
    </Card>
  )
}

function StatusRow({ icon: Icon, label, children }) {
  return (
    <div className={cx("flex items-center justify-between")}>
      <span className="flex items-center gap-2 text-text-secondary">
        <Icon className="h-4 w-4 opacity-70" />
        {label}
      </span>
      {children}
    </div>
  )
}
