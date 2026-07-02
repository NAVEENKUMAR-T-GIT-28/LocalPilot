import { useState, useEffect } from "react"
import { Search, Loader2, FileCode, ChevronRight } from "lucide-react"
import { workspaceService } from "../../../services/workspaceService"
import { useStore } from "../../../store/useStore"

export function WorkspaceSearch() {
  const [query, setQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  
  const setFileContent = useStore((s) => s.setFileContent)

  // Debounce logic
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300)
    return () => clearTimeout(timer)
  }, [query])

  // Search execution
  useEffect(() => {
    if (!debouncedQuery) {
      setResults(null)
      return
    }

    const runSearch = async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await workspaceService.searchWorkspace(debouncedQuery)
        
        // Group by file
        const grouped = {}
        for (const r of res) {
          if (!grouped[r.file]) grouped[r.file] = []
          grouped[r.file].push(r)
        }
        setResults(grouped)
      } catch (err) {
        setError("Search failed")
        setResults({})
      } finally {
        setLoading(false)
      }
    }
    
    runSearch()
  }, [debouncedQuery])

  const openFile = async (path, line) => {
    try {
      const res = await workspaceService.getFileContent(path)
      useStore.getState().setFilesSelectedPath(path)
      setFileContent(path, res.content)
      // Ideally we would instruct Monaco to jump to `line`, but for now we just open it
    } catch (err) {
      useStore.getState().addToast("Failed to open file", "error")
    }
  }

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="p-3 border-b border-line">
        <div className="relative">
          <Search className="absolute left-2.5 top-2 h-4 w-4 text-text-muted" />
          <input
            type="text"
            placeholder="Search workspace..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-bg border border-line rounded py-1.5 pl-8 pr-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            autoFocus
          />
          {query && (
            <button 
              onClick={() => setQuery("")}
              className="absolute right-2 top-2 h-4 w-4 flex items-center justify-center rounded-full bg-line text-xs text-text-muted hover:text-text-primary"
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scroll-thin p-2">
        {loading ? (
          <div className="flex items-center justify-center p-8 text-text-muted gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" /> Searching...
          </div>
        ) : error ? (
          <div className="text-center text-danger text-sm p-8">
            {error}
          </div>
        ) : !query ? (
          <div className="text-center text-text-muted text-sm p-8">
            Type to search across all files.
          </div>
        ) : results && Object.keys(results).length === 0 ? (
          <div className="text-center text-text-muted text-sm p-8">
            No matching files found.
          </div>
        ) : results ? (
          <div className="space-y-4 pb-4">
            {Object.entries(results).map(([file, matches]) => (
              <div key={file} className="mb-2">
                <div className="flex items-center gap-2 px-2 py-1 text-xs font-semibold text-text-primary bg-bg/50 rounded-md">
                  <FileCode className="h-3.5 w-3.5 text-accent" />
                  <span className="truncate">{file}</span>
                  <span className="ml-auto text-text-muted bg-surface border border-line px-1.5 rounded">{matches.length}</span>
                </div>
                <div className="mt-1 space-y-1 ml-4 border-l border-line/50 pl-2">
                  {matches.map((m, idx) => (
                    <button
                      key={idx}
                      onClick={() => openFile(file, m.line)}
                      className="w-full text-left flex items-start gap-2 hover:bg-elevated px-2 py-1 rounded group transition-colors focus:outline-none focus:bg-elevated"
                    >
                      <span className="text-[10px] text-text-muted font-mono mt-0.5 min-w-[20px]">
                        {m.line}
                      </span>
                      <span className="text-xs text-text-secondary truncate font-mono flex-1 group-hover:text-text-primary">
                        {m.text?.trim() || "Match"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
