import { useEffect, useState } from "react"
import { settingsService } from "../services/settingsService"
import { approvalService } from "../services/approvalService"
import { auditService } from "../services/auditService"
import { workspaceService } from "../services/workspaceService"
import { dashboardService } from "../services/dashboardService"
import { useStore } from "../store/useStore"

// Runs the startup REST sequence once on app mount, loading initial data
// into the store. Returns per-domain loading flags so the shell and pages
// can show skeletons until the first response arrives.
export function useBootstrap() {
  const [loading, setLoading] = useState({
    settings: true,
    pending: true,
    logs: true,
    files: true,
    health: true,
  })
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    const s = useStore.getState()

    const load = async (key, fn, apply) => {
      try {
        const data = await fn()
        if (!cancelled) apply(data)
      } catch (err) {
        if (!cancelled) setError((prev) => prev || err.message)
      } finally {
        if (!cancelled) setLoading((l) => ({ ...l, [key]: false }))
      }
    }

    // Fire the initial loads in parallel; the store updates independently.
    load("settings", settingsService.getSettings, (d) => s.setSettings(d))
    load("pending", approvalService.getPending, (d) => s.setPending(d))
    load("logs", auditService.getLogs, (d) => s.setLogs(d))
    load("files", workspaceService.getFiles, (d) => s.setFilesTree(d?.tree ?? []))
    load("health", dashboardService.getHealth, (d) => s.setHealth(d))

    return () => {
      cancelled = true
    }
  }, [])

  return { loading, error }
}
