import { useMemo, useState } from "react"
import {
  ScrollText,
  Search,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { useStore } from "../../store/useStore"
import { auditService } from "../../services/auditService"
import { Card, Button, ErrorBanner } from "../ui/Primitives"
import { Badge, decisionTone } from "../ui/Badge"
import { EmptyState } from "../ui/EmptyState"
import { PageHeader } from "../ui/PageHeader"
import { Skeleton } from "../ui/Skeleton"
import { formatTime } from "../../lib/utils"

const PAGE_SIZE = 10

export function AuditLog({ bootLoading }) {
  const logs = useStore((s) => s.logs)
  const setLogs = useStore((s) => s.setLogs)

  const [query, setQuery] = useState("")
  const [toolFilter, setToolFilter] = useState("all")
  const [decisionFilter, setDecisionFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [error, setError] = useState(null)
  const [clearing, setClearing] = useState(false)

  // Distinct tool values present in the log — never a hardcoded list.
  const tools = useMemo(
    () => Array.from(new Set(logs.map((l) => l.tool))).sort(),
    [logs]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...logs]
      .reverse()
      .filter((l) => {
        if (toolFilter !== "all" && l.tool !== toolFilter) return false
        if (decisionFilter !== "all" && l.decision !== decisionFilter) return false
        if (q) {
          const hay = `${l.tool} ${l.arguments?.filename || ""}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
  }, [logs, query, toolFilter, decisionFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const clearLog = async () => {
    setError(null)
    setClearing(true)
    try {
      await auditService.clearLogs()
      const fresh = await auditService.getLogs()
      setLogs(fresh)
      setPage(1)
    } catch (err) {
      setError(err.message)
    } finally {
      setClearing(false)
    }
  }

  return (
    <div>
      <PageHeader
        icon={ScrollText}
        title="Audit Log"
        subtitle="Track all system events and actions"
        actions={
          <Button
            variant="danger"
            icon={Trash2}
            onClick={clearLog}
            disabled={clearing || logs.length === 0}
          >
            {clearing ? "Clearing…" : "Clear Log"}
          </Button>
        }
      />

      {error ? <ErrorBanner message={error} className="mb-4" /> : null}

      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Search logs…"
            className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>
        <Select
          value={toolFilter}
          onChange={(v) => {
            setToolFilter(v)
            setPage(1)
          }}
          options={[{ value: "all", label: "All Actions" }, ...tools.map((t) => ({ value: t, label: t }))]}
        />
        <Select
          value={decisionFilter}
          onChange={(v) => {
            setDecisionFilter(v)
            setPage(1)
          }}
          options={[
            { value: "all", label: "All Decisions" },
            { value: "allow", label: "Allowed" },
            { value: "pending", label: "Pending" },
            { value: "block", label: "Blocked" },
          ]}
        />
      </div>

      <Card className="overflow-hidden">
        {bootLoading?.logs ? (
          <div className="space-y-2 p-4">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={ScrollText} message={logs.length === 0 ? "No security events have been recorded. Events will appear here as the agent performs actions." : "No audit entries matched your search criteria."} />
        ) : (
          <ul className="divide-y divide-line">
            {pageItems.map((log, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm transition-colors hover:bg-elevated"
              >
                <span className="font-mono text-xs text-text-muted">
                  {formatTime(log.timestamp)}
                </span>
                <span className="font-mono text-xs font-medium text-text-primary">
                  {log.tool}
                </span>
                <span className="flex-1 truncate font-mono text-xs text-text-secondary">
                  {log.arguments?.filename || "—"}
                </span>
                <Badge tone={decisionTone(log.decision)}>{log.decision}</Badge>
                {log.reason ? (
                  <span className="w-full truncate text-xs text-text-muted sm:w-auto sm:max-w-[240px]">
                    {log.reason}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {filtered.length > PAGE_SIZE ? (
        <div className="mt-4 flex items-center justify-between text-sm text-text-secondary">
          <span className="text-xs">
            Showing {(safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-text-secondary transition-colors hover:bg-elevated disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 font-mono text-xs">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-text-secondary transition-colors hover:bg-elevated disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Select({ value, onChange, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-text-primary focus:border-accent focus:outline-none"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
