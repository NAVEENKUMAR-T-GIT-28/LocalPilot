import { useState, useEffect, useRef } from "react"
import { Search, X, FileCode, Loader2, Command } from "lucide-react"
import { workspaceService } from "../../services/workspaceService"
import { useStore } from "../../store/useStore"

export function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (open) {
      setQuery("")
      setResults(null)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [open])

  // Debounce
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300)
    return () => clearTimeout(t)
  }, [query])

  // Search
  useEffect(() => {
    if (!debouncedQuery.trim()) { setResults(null); return }

    const run = async () => {
      setLoading(true)
      try {
        const res = await workspaceService.searchWorkspace(debouncedQuery)
        // Group by file
        const grouped = {}
        for (const r of res) {
          if (!grouped[r.file]) grouped[r.file] = []
          grouped[r.file].push(r)
        }
        setResults(grouped)
      } catch {
        setResults({})
      } finally {
        setLoading(false)
      }
    }
    run()
  }, [debouncedQuery])

  const openFile = async (path) => {
    try {
      const res = await workspaceService.getFileContent(path)
      useStore.getState().setFilesSelectedPath(path)
      useStore.getState().setFileContent(path, res.content)
      useStore.getState().setActiveTab("workspace")
    } catch (err) {
      useStore.getState().addToast(`Failed to open file: ${err.message}`, "error")
    }
    onClose()
  }

  // Esc to close
  useEffect(() => {
    if (!open) return
    const handler = (e) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [open, onClose])

  if (!open) return null

  const noResults = results && Object.keys(results).length === 0
  const hasResults = results && Object.keys(results).length > 0

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* Dialog */}
      <div
        className="w-full max-w-2xl mx-4 bg-elevated border border-line rounded-xl shadow-2xl overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-line">
          <Search className="h-4.5 w-4.5 text-text-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search workspace files and content..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 text-text-muted animate-spin shrink-0" />}
          <kbd
            onClick={onClose}
            className="hidden sm:flex items-center gap-1 text-[10px] text-text-muted bg-bg border border-line rounded px-1.5 py-0.5 cursor-pointer shrink-0"
          >
            Esc
          </kbd>
        </div>

        {/* Results Area */}
        <div className="max-h-96 overflow-y-auto scroll-thin">
          {!query && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-text-muted">
              <Command className="h-4 w-4" />
              Type to search across all workspace files
            </div>
          )}

          {noResults && (
            <div className="py-10 text-center text-sm text-text-muted">
              No matching files found for &ldquo;<span className="text-text-primary">{query}</span>&rdquo;
            </div>
          )}

          {hasResults && (
            <div className="p-2 space-y-4">
              {Object.entries(results).map(([file, matches]) => (
                <div key={file}>
                  {/* File Header */}
                  <button
                    onClick={() => openFile(file)}
                    className="flex w-full items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-surface transition-colors group text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                  >
                    <FileCode className="h-4 w-4 text-accent shrink-0" />
                    <span className="text-sm font-semibold text-text-primary group-hover:text-accent transition-colors flex-1 truncate">
                      {file}
                    </span>
                    <span className="text-[10px] text-text-muted bg-bg border border-line px-1.5 py-0.5 rounded shrink-0">
                      {matches.length} match{matches.length > 1 ? "es" : ""}
                    </span>
                  </button>

                  {/* Match Lines */}
                  <div className="ml-6 border-l border-line/50 pl-3 space-y-0.5 mt-1">
                    {matches.slice(0, 5).map((m, i) => (
                      <button
                        key={i}
                        onClick={() => openFile(file)}
                        className="flex w-full items-start gap-3 px-2 py-1 rounded hover:bg-surface text-left transition-colors group focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                      >
                        <span className="text-[10px] font-mono text-text-muted mt-0.5 w-8 shrink-0 text-right">
                          {m.line}
                        </span>
                        <span className="text-xs font-mono text-text-secondary truncate group-hover:text-text-primary">
                          {m.text?.trim()}
                        </span>
                      </button>
                    ))}
                    {matches.length > 5 && (
                      <div className="text-[10px] text-text-muted pl-11 py-1">
                        +{matches.length - 5} more matches
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-[11px] text-text-muted">
          <span><kbd className="bg-bg border border-line rounded px-1">↵</kbd> Open</span>
          <span><kbd className="bg-bg border border-line rounded px-1">Esc</kbd> Close</span>
          <span className="ml-auto flex items-center gap-1">
            <Command className="h-3 w-3" /> K
          </span>
        </div>
      </div>
    </div>
  )
}
