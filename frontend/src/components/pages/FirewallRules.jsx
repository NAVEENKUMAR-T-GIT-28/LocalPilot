import { useEffect, useState } from "react"
import { Shield, Info } from "lucide-react"
import { rulesService } from "../../services/rulesService"
import { useStore } from "../../store/useStore"
import { Card, ErrorBanner, SectionLabel } from "../ui/Primitives"
import { PageHeader } from "../ui/PageHeader"
import { Skeleton } from "../ui/Skeleton"
import { cx } from "../../lib/utils"

// Tool descriptions are static UI copy (not backend data); the rule values
// themselves always come from GET /api/rules.
const TOOLS = [
  { key: "read_file", description: "Read files from workspace" },
  { key: "write_file", description: "Create or modify files" },
  { key: "delete_file", description: "Delete files or directories" },
  { key: "list_files", description: "List directory contents" },
  { key: "search", description: "Search files in workspace" },
]

const MODES = [
  { value: "allow", label: "Allow", active: "bg-success/20 text-success border-success/40" },
  { value: "pending", label: "Pending", active: "bg-warning/20 text-warning border-warning/40" },
  { value: "block", label: "Block", active: "bg-danger/20 text-danger border-danger/40" },
]

export function FirewallRules() {
  const [rules, setRules] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [savingKey, setSavingKey] = useState(null)

  useEffect(() => {
    let cancelled = false
    rulesService
      .getRules()
      .then((data) => {
        if (!cancelled) setRules(data || {})
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const setMode = async (tool, mode) => {
    if (!rules || rules[tool] === mode) return
    setError(null)
    setSavingKey(tool)
    try {
      const updated = await rulesService.updateRules({ [tool]: mode })
      // Only reflect the backend's confirmed state.
      setRules(updated)
      useStore.getState().addToast(`Rule updated for ${tool}`, "success")
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <div>
      <PageHeader
        icon={Shield}
        title="Tool Rules"
        subtitle="Configure tool permissions and safety rules"
      />

      {error ? <ErrorBanner message={error} className="mb-4" /> : null}

      <Card className="overflow-hidden">
        <div className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-text-muted sm:grid-cols-[1fr_1.5fr_auto]">
          <span>Tool</span>
          <span className="hidden sm:block">Description</span>
          <span className="text-right">Mode</span>
        </div>

        {loading ? (
          <div className="space-y-3 p-4">
            {TOOLS.map((t) => (
              <Skeleton key={t.key} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {TOOLS.map((tool) => {
              const current = rules?.[tool.key]
              return (
                <li
                  key={tool.key}
                  className="grid grid-cols-[1fr_auto] items-center gap-4 px-4 py-3 sm:grid-cols-[1fr_1.5fr_auto]"
                >
                  <span className="font-mono text-sm text-text-primary">{tool.key}</span>
                  <span className="hidden text-sm text-text-secondary sm:block">
                    {tool.description}
                  </span>
                  <div className="flex items-center justify-end gap-1 rounded-lg border border-line bg-bg p-0.5">
                    {MODES.map((m) => {
                      const isActive = current === m.value
                      return (
                        <button
                          key={m.value}
                          type="button"
                          onClick={() => setMode(tool.key, m.value)}
                          disabled={savingKey === tool.key}
                          className={cx(
                            "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50",
                            isActive
                              ? m.active
                              : "border-transparent text-text-secondary hover:text-text-primary"
                          )}
                        >
                          {m.label}
                        </button>
                      )
                    })}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {/* About box */}
      <Card className="mt-4 p-4">
        <div className="mb-2 flex items-center gap-2">
          <Info className="h-4 w-4 text-accent" />
          <SectionLabel>About Rules</SectionLabel>
        </div>
        <ul className="space-y-1.5 text-sm text-text-secondary">
          <li>
            <span className="font-medium text-success">Allow</span> — the action runs
            immediately and is logged.
          </li>
          <li>
            <span className="font-medium text-warning">Pending</span> — the action waits for
            your approval in the Approvals page before running.
          </li>
          <li>
            <span className="font-medium text-danger">Block</span> — the action is rejected
            outright and never runs.
          </li>
        </ul>
      </Card>
    </div>
  )
}
