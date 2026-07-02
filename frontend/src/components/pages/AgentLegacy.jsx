import { useState } from "react"
import {
  Bot,
  Play,
  Square,
  Eraser,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertTriangle,
  CircleDot,
  Flag,
} from "lucide-react"
import { useStore } from "../../store/useStore"
import { chatService } from "../../services/chatService"
import { Card, Button, ErrorBanner } from "../ui/Primitives"
import { Badge, decisionTone } from "../ui/Badge"
import { EmptyState } from "../ui/EmptyState"
import { PageHeader } from "../ui/PageHeader"
import { isRunning } from "../../lib/task"
import { cx } from "../../lib/utils"

const MAX_CHARS = 4000

export function AgentLegacy() {
  const task = useStore((s) => s.task)
  const steps = useStore((s) => s.steps)
  const setTask = useStore((s) => s.setTask)
  const clearSteps = useStore((s) => s.clearSteps)

  const [prompt, setPrompt] = useState("")
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const running = isRunning(task)

  const onRun = async () => {
    if (!prompt.trim() || running) return
    setError(null)
    setBusy(true)
    try {
      clearSteps()
      const res = await chatService.startTask(prompt.trim())
      // Reflect the new task immediately; WebSocket task_status events will
      // keep status in sync afterwards.
      setTask({ task_id: res.task_id, user_request: prompt.trim(), status: "running" })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const onStop = async () => {
    if (!task?.task_id) return
    setError(null)
    try {
      await chatService.stopTask(task.task_id)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div>
      <PageHeader icon={Bot} title="Agent" subtitle="Run tasks and monitor execution" />

      {error ? <ErrorBanner message={error} className="mb-4" /> : null}

      {/* New task form */}
      <Card className="p-5">
        <p className="mb-2 text-sm font-medium text-text-primary">New Task</p>
        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, MAX_CHARS))}
            rows={4}
            placeholder="Describe the task for the agent to execute. e.g. Create a user authentication system with JWT login, registration, and protected routes."
            className="w-full resize-none rounded-lg border border-line bg-bg p-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <span className="pointer-events-none absolute bottom-2 right-3 font-mono text-xs text-text-muted">
            {prompt.length} / {MAX_CHARS}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-end gap-2">
          <Button variant="ghost" icon={Eraser} onClick={() => setPrompt("")} disabled={!prompt}>
            Clear
          </Button>
          <Button variant="danger" icon={Square} onClick={onStop} disabled={!running}>
            Stop
          </Button>
          <Button
            variant="primary"
            icon={Play}
            onClick={onRun}
            disabled={running || busy || !prompt.trim()}
          >
            {busy ? "Starting…" : "Run Task"}
          </Button>
        </div>
      </Card>

      {/* Execution timeline */}
      <Card className="mt-4 p-5">
        <p className="mb-4 text-sm font-medium text-text-primary">Execution Timeline</p>
        {steps.length === 0 ? (
          <EmptyState message="No task has been executed." hint="Run a task to see the agent's steps here." />
        ) : (
          <ol className="relative space-y-3 pl-1">
            {steps.map((step, i) => (
              <TimelineItem key={i} step={step} isLast={i === steps.length - 1} />
            ))}
          </ol>
        )}
      </Card>
    </div>
  )
}

function stepVisual(step) {
  if (step.done) {
    return { Icon: Flag, tone: "accent", label: "Task complete" }
  }
  switch (step.decision) {
    case "allow":
      return { Icon: CheckCircle2, tone: "success", label: "Allowed" }
    case "block":
      return { Icon: XCircle, tone: "danger", label: "Blocked" }
    case "pending":
      return { Icon: Loader2, tone: "warning", label: "Pending", spin: true }
    case "error":
      return { Icon: AlertTriangle, tone: "danger", label: "Error" }
    default:
      return { Icon: CircleDot, tone: "neutral", label: step.decision || "—" }
  }
}

const TONE_TEXT = {
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
  accent: "text-accent",
  neutral: "text-text-muted",
}

const TONE_BORDER = {
  success: "border-success/30",
  danger: "border-danger/30",
  warning: "border-warning/30",
  accent: "border-accent/30",
  neutral: "border-line",
}

function TimelineItem({ step, isLast }) {
  const { Icon, tone, label, spin } = stepVisual(step)
  const badgeTone = step.done ? "accent" : decisionTone(step.decision)
  return (
    <li className="relative flex gap-3">
      {/* connector */}
      {!isLast ? (
        <span className="absolute left-[11px] top-7 h-[calc(100%-4px)] w-px bg-line" />
      ) : null}
      <span
        className={cx(
          "relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-surface",
          TONE_BORDER[tone]
        )}
      >
        <Icon className={cx("h-3.5 w-3.5", TONE_TEXT[tone], spin && "animate-spin")} />
      </span>
      <div className="flex-1 rounded-lg border border-line bg-elevated p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-text-primary">
            {step.done ? (
              "Task complete"
            ) : (
              <>
                {step.step_number > 0 ? (
                  <span className="text-text-muted">Step {step.step_number} · </span>
                ) : null}
                {step.action ? (
                  <span className="capitalize">{step.action} </span>
                ) : null}
                <span className="font-mono text-[13px]">{step.filename}</span>
              </>
            )}
          </p>
          <Badge tone={badgeTone}>{label}</Badge>
        </div>
        {step.reason ? (
          <p className="mt-1 text-xs text-text-secondary">{step.reason}</p>
        ) : null}
      </div>
    </li>
  )
}
