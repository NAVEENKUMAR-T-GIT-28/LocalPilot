import { useState, useMemo } from "react"
import { FolderOpen, Folder, ChevronRight, ChevronDown, FileCode, FileText, File as FileIcon, Search, Copy, RefreshCw, Eye } from "lucide-react"
import { useStore } from "../../../store/useStore"
import { cx, buildFileTree } from "../../../lib/utils"
import { Skeleton } from "../../ui/Skeleton"
import { workspaceService } from "../../../services/workspaceService"

export function FileTree({ bootLoading }) {
  const tree = useStore((s) => s.files.tree)
  const selectedPath = useStore((s) => s.files.selectedPath)
  const setFileContent = useStore((s) => s.setFileContent)

  const [expandedFolders, setExpandedFolders] = useState(new Set(["/"]))
  const [filter, setFilter] = useState("")

  const nested = useMemo(() => buildFileTree(tree || []), [tree])
  
  const [loadingFile, setLoadingFile] = useState(false)
  const [error, setError] = useState(null)
  const [contextMenu, setContextMenu] = useState(null)

  const toggleFolder = (path) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const expandAll = () => {
    const allDirs = (tree || []).filter(f => f.is_dir).map(f => f.path)
    setExpandedFolders(new Set(["/", ...allDirs]))
  }

  const collapseAll = () => setExpandedFolders(new Set(["/"]))

  const openFile = async (path) => {
    setError(null)
    setLoadingFile(true)
    try {
      const res = await workspaceService.getFileContent(path)
      setFileContent(res.path, res.content)
    } catch (err) {
      setError(err.message)
      setFileContent(path, null)
    } finally {
      setLoadingFile(false)
    }
  }

  const handleContextMenu = (e, file) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY, file })
  }

  const renderNode = (node) => {
    // Basic local filter
    if (filter && !node.path.toLowerCase().includes(filter.toLowerCase()) && !node.is_dir) {
      return null
    }

    const isExpanded = expandedFolders.has(node.path)
    const isSelected = selectedPath === node.path

    if (node.is_dir) {
      // If a folder has no visible children due to filter, don't show it (recursive check omitted for simplicity, 
      // but in a real app we'd pre-filter the tree)
      return (
        <div key={node.path}>
          <button
            onClick={() => toggleFolder(node.path)}
            className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-[13px] text-text-secondary hover:bg-elevated hover:text-text-primary focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
          >
            {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            {isExpanded ? <FolderOpen className="h-3.5 w-3.5 text-accent" /> : <Folder className="h-3.5 w-3.5 text-accent" />}
            <span className="truncate">{node.name}</span>
          </button>
          {isExpanded && node.children && (
            <div className="ml-3 pl-1 border-l border-line/50 space-y-0.5 mt-0.5">
              {node.children.map(renderNode)}
            </div>
          )}
        </div>
      )
    }

    let Icon = FileIcon
    if (node.name.endsWith(".js") || node.name.endsWith(".py") || node.name.endsWith(".json")) Icon = FileCode
    if (node.name.endsWith(".md") || node.name.endsWith(".txt")) Icon = FileText

    return (
      <button
        key={node.path}
        onClick={() => openFile(node.path)}
        onContextMenu={(e) => handleContextMenu(e, node)}
        className={cx(
          "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] ml-5 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-accent",
          isSelected
            ? "bg-accent/10 text-accent font-medium"
            : "text-text-secondary hover:bg-elevated hover:text-text-primary"
        )}
      >
        <Icon className={cx("h-3.5 w-3.5", isSelected ? "text-accent" : "text-text-muted")} />
        <span className="truncate">{node.name}</span>
      </button>
    )
  }

  // Handle click outside context menu
  if (contextMenu) {
    const closeMenu = () => setContextMenu(null)
    window.addEventListener("click", closeMenu, { once: true })
  }

  return (
    <div className="flex h-full flex-col relative bg-surface border-r border-line">
      <div className="p-2 border-b border-line space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-text-muted uppercase tracking-wider px-1">
          <span>Explorer</span>
          <div className="flex gap-1">
            <button onClick={expandAll} className="p-1 hover:bg-elevated rounded" title="Expand All"><ChevronDown className="h-3 w-3" /></button>
            <button onClick={collapseAll} className="p-1 hover:bg-elevated rounded" title="Collapse All"><ChevronRight className="h-3 w-3" /></button>
          </div>
        </div>
        <div className="relative">
          <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-text-muted" />
          <input
            type="text"
            placeholder="Filter files..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full bg-bg border border-line rounded px-7 py-1 text-xs text-text-primary focus:outline-none focus:border-accent"
          />
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto scroll-thin p-2">
        {error && <div className="text-xs text-danger mb-2 p-1 bg-danger/10 rounded">{error}</div>}
        {bootLoading?.files || loadingFile ? (
          <div className="space-y-2 p-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-6 w-full" />
            ))}
          </div>
        ) : !nested || nested.length === 0 ? (
          <div className="text-center text-xs text-text-muted p-4">
            No files available.
          </div>
        ) : (
          <div className="space-y-0.5">
            {nested.map(renderNode)}
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div 
          className="absolute z-50 w-48 bg-elevated border border-line rounded-lg shadow-xl py-1 text-sm text-text-primary"
          style={{ top: contextMenu.y - 60, left: contextMenu.x }} // offset to fit in panel mostly
          onClick={(e) => e.stopPropagation()}
        >
          <button 
            className="w-full text-left px-3 py-1.5 hover:bg-surface flex items-center gap-2"
            onClick={() => {
              openFile(contextMenu.file.path)
              setContextMenu(null)
            }}
          >
            <Eye className="h-3.5 w-3.5 text-text-muted" /> Reveal
          </button>
          <button 
            className="w-full text-left px-3 py-1.5 hover:bg-surface flex items-center gap-2"
            onClick={() => {
              navigator.clipboard.writeText(contextMenu.file.path)
              setContextMenu(null)
            }}
          >
            <Copy className="h-3.5 w-3.5 text-text-muted" /> Copy Path
          </button>
          <div className="h-px bg-line my-1"></div>
          <button 
            className="w-full text-left px-3 py-1.5 hover:bg-surface flex items-center gap-2 text-text-muted cursor-not-allowed"
          >
            Refresh (Not Implemented)
          </button>
        </div>
      )}
    </div>
  )
}
