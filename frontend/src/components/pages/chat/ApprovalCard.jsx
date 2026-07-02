import { useState } from "react"
import { ShieldAlert, CheckCircle2, XCircle, Code2, Loader2 } from "lucide-react"
import Editor from "@monaco-editor/react"
import { useStore } from "../../../store/useStore"
import { approvalService } from "../../../services/approvalService"
import { Button } from "../../ui/Primitives"
import { cx, languageFromPath } from "../../../lib/utils"

export function ApprovalCard({ message }) {
  const pendingList = useStore((s) => s.pending)
  
  const [reason, setReason] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const checkId = message.arguments?.check_id || message.check_id
  
  // A check is still actionable if it exists in the global pending list
  const isPendingGlobal = pendingList.some(p => p.check_id === checkId)
  
  // The local status reflects historical resolution after it drops from pendingList
  const status = isPendingGlobal ? "pending" : (message.status || "resolved")
  
  const tool = message.tool || "unknown_tool"
  const args = message.arguments || {}
  const target = args.path || args.file_path || args.filename || "Workspace"
  const content = args.content || args.code || null

  const handleDecide = async (decision) => {
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await approvalService.decide(checkId, decision, reason)
      // We don't need to update the card state manually. The backend will emit `approval_resolved` 
      // which our WebSocket handler will catch and update the `status` of this message globally.
    } catch (err) {
      setError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <div className="flex justify-start my-4">
      <div className={cx(
        "w-full max-w-3xl rounded-xl border bg-elevated shadow-sm overflow-hidden",
        status === "pending" ? "border-warning/50" :
        status === "allow" || status === "approved" || status === "success" ? "border-success/30" :
        "border-danger/30"
      )}>
        {/* Header */}
        <div className="flex items-center gap-3 p-4 border-b border-line bg-surface">
          {status === "pending" ? (
            <ShieldAlert className="h-5 w-5 text-warning" />
          ) : status === "allow" || status === "approved" || status === "success" ? (
            <CheckCircle2 className="h-5 w-5 text-success" />
          ) : (
            <XCircle className="h-5 w-5 text-danger" />
          )}
          <div>
            <h3 className="text-base font-semibold text-text-primary flex items-center gap-2">
              {status === "pending" ? "Approval Required" : 
               status === "allow" || status === "approved" || status === "success" ? "Approved" : "Rejected"}
            </h3>
            <div className="flex items-center gap-2 mt-1 text-xs font-mono text-text-muted">
              <span className="bg-bg border border-line px-1.5 py-0.5 rounded text-accent">{tool}</span>
              <span>{target}</span>
            </div>
          </div>
        </div>

        {/* Payload / Code Preview */}
        {content ? (
          <div className="border-b border-line">
            <div className="flex items-center gap-2 px-4 py-2 bg-bg border-b border-line text-xs font-medium text-text-secondary">
              <Code2 className="h-3.5 w-3.5" />
              Content Preview
            </div>
            <div className="h-64">
              <Editor
                height="100%"
                language={languageFromPath(target)}
                theme="vs-dark"
                value={content}
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  wordWrap: "on",
                  fontSize: 13,
                  padding: { top: 12, bottom: 12 }
                }}
              />
            </div>
          </div>
        ) : Object.keys(args).length > 0 ? (
          <div className="p-4 border-b border-line bg-bg overflow-x-auto">
            <pre className="text-xs text-text-primary font-mono whitespace-pre-wrap">
              {JSON.stringify(args, null, 2)}
            </pre>
          </div>
        ) : null}

        {/* Action Area */}
        <div className="p-4 bg-surface">
          {status === "pending" ? (
            <div className="space-y-4">
              {error && (
                <div className="text-xs text-danger bg-danger/10 p-2 rounded border border-danger/20">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  Reason (Optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why are you approving or rejecting this?"
                  className="w-full bg-bg border border-line rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                  disabled={submitting}
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <Button 
                  variant="danger" 
                  onClick={() => handleDecide("block")} 
                  disabled={submitting}
                  className="w-28 justify-center"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Reject"}
                </Button>
                <Button 
                  variant="primary" 
                  onClick={() => handleDecide("allow")} 
                  disabled={submitting}
                  className="w-28 justify-center bg-success hover:bg-success/90 text-success-fg"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Approve"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-medium text-text-primary">
                  {status === "allow" || status === "approved" || status === "success" ? "Approved by User" : "Rejected by User"}
                </span>
                {message.resolved_timestamp && (
                  <span className="text-xs text-text-muted">
                    • {new Date(message.resolved_timestamp).toLocaleTimeString()}
                  </span>
                )}
              </div>
              {message.reason && (
                <div className="mt-2 text-text-secondary border-l-2 border-line pl-3">
                  <span className="text-xs font-medium text-text-muted block mb-0.5">Reason provided:</span>
                  {message.reason}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
