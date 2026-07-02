import { useState } from "react"
import { ShieldCheck, Check, X, FileEdit, Trash2, FilePlus, Clock } from "lucide-react"
import { useStore } from "../../store/useStore"
import { approvalService } from "../../services/approvalService"
import { Card, Button, ErrorBanner } from "../ui/Primitives"
import { Badge, decisionTone } from "../ui/Badge"
import { EmptyState } from "../ui/EmptyState"
import { PageHeader } from "../ui/PageHeader"
import { formatTime, cx } from "../../lib/utils"

const TABS = [
  { id: "pending", label: "Pending" },
  { id: "history", label: "History" },
]

function toolIcon(tool) {
  if (tool === "delete_file") return Trash2
  if (tool === "write_file") return FileEdit
  return FilePlus
}

export function Approvals() {
  const pending = useStore((s) => s.pending)
  const logs = useStore((s) => s.logs)
  const [tab, setTab] = useState("pending")
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  // Approval history: resolved decisions for tools that pass through the
  // firewall gate. Derived from the audit log, newest first.
  const history = [...logs]
    .filter(
      (l) =>
        ["write_file", "delete_file"].includes(l.tool) &&
        ["allow", "block"].includes(l.decision)
    )
    .reverse()

  const decide = async (checkId, decision) => {
    setError(null)
    setBusyId(checkId + decision)
    try {
      await approvalService.decide(checkId, decision)
      // The card is removed when the backend broadcasts pending_updated,
      // never optimistically.
      useStore.getState().addToast(`Action ${decision === "allow" ? "approved" : "rejected"}`, decision === "allow" ? "success" : "info")
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <PageHeader
        icon={ShieldCheck}
        title="Approvals"
        subtitle="Review and manage pending file changes"
      />

      {error ? <ErrorBanner message={error} className="mb-4" /> : null}

      <div className="mb-4 flex items-center gap-1 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cx(
              "relative -mb-px px-3 py-2 text-sm font-medium transition-colors",
              tab === t.id
                ? "border-b-2 border-accent text-text-primary"
                : "text-text-secondary hover:text-text-primary"
            )}
          >
            {t.label}
            {t.id === "pending" && pending.length > 0 ? (
              <span className="ml-1.5 rounded-full bg-warning px-1.5 py-0.5 text-[11px] font-bold text-black">
                {pending.length}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {tab === "pending" ? (
        pending.length === 0 ? (
          <EmptyState icon={ShieldCheck} message="No approvals are waiting for review. When the AI agent requests a destructive operation, it will appear here." />
        ) : (
          <div className="space-y-4">
            {pending.map((item) => {
              const Icon = toolIcon(item.tool)
              return (
                <Card key={item.check_id} className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-line px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-accent" />
                      <span className="font-mono text-sm text-text-primary">{item.tool}</span>
                      <span className="font-mono text-xs text-text-secondary">
                        {item.arguments?.filename}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-text-muted">
                      {formatTime(item.timestamp)}
                    </span>
                  </div>
                  {item.arguments?.content ? (
                    <pre className="max-h-48 overflow-auto scroll-thin bg-bg px-4 py-3 font-mono text-xs leading-relaxed text-text-secondary">
                      {item.arguments.content}
                    </pre>
                  ) : (
                    <div className="px-4 py-3 text-xs text-text-muted">
                      No file content provided.
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
                    <Button
                      variant="danger"
                      icon={X}
                      onClick={() => decide(item.check_id, "block")}
                      disabled={busyId !== null}
                    >
                      {busyId === item.check_id + "block" ? "Rejecting…" : "Reject"}
                    </Button>
                    <Button
                      variant="success"
                      icon={Check}
                      onClick={() => decide(item.check_id, "allow")}
                      disabled={busyId !== null}
                    >
                      {busyId === item.check_id + "allow" ? "Approving…" : "Approve"}
                    </Button>
                  </div>
                </Card>
              )
            })}
          </div>
        )
      ) : history.length === 0 ? (
        <EmptyState icon={Clock} message="No resolved approvals yet." />
      ) : (
        <div className="space-y-3">
          {history.map((log, i) => {
            const Icon = toolIcon(log.tool)
            return (
              <Card key={i} className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-text-secondary" />
                    <span className="font-mono text-sm text-text-primary">{log.tool}</span>
                    <span className="font-mono text-xs text-text-secondary">
                      {log.arguments?.filename}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={decisionTone(log.decision)}>{log.decision}</Badge>
                    <span className="font-mono text-xs text-text-muted">
                      {formatTime(log.timestamp)}
                    </span>
                  </div>
                </div>
                {log.reason ? (
                  <p className="mt-2 text-xs text-text-secondary">{log.reason}</p>
                ) : null}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
