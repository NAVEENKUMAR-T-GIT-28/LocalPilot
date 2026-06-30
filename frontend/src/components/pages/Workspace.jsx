import { useMemo, useState } from "react"
import Editor from "@monaco-editor/react"
import {
  FolderOpen,
  Folder,
  ChevronRight,
  ChevronDown,
  FileCode,
  FileText,
  File as FileIcon,
  Lock,
} from "lucide-react"
import { useStore } from "../../store/useStore"
import { api } from "../../lib/api"
import { Card, ErrorBanner } from "../ui/Primitives"
import { EmptyState } from "../ui/EmptyState"
import { PageHeader } from "../ui/PageHeader"
import { Skeleton } from "../ui/Skeleton"
import { buildFileTree, languageFromPath, cx } from "../../lib/utils"

export function Workspace({ bootLoading }) {
  const tree = useStore((s) => s.files.tree)
  const content = useStore((s) => s.files.content)
  const selectedPath = useStore((s) => s.files.selectedPath)
  const setFileContent = useStore((s) => s.setFileContent)
  const theme = useStore((s) => s.theme)

  const [loadingFile, setLoadingFile] = useState(false)
  const [error, setError] = useState(null)

  const nested = useMemo(() => buildFileTree(tree || []), [tree])

  const openFile = async (path) => {
    setError(null)
    setLoadingFile(true)
    try {
      const res = await api.getFileContent(path)
      setFileContent(res.path, res.content)
    } catch (err) {
      setError(err.message)
      setFileContent(path, null)
    } finally {
      setLoadingFile(false)
    }
  }

  return (
    <div>
      <PageHeader icon={FolderOpen} title="Workspace" subtitle="Browse and explore your workspace files" />

      {error ? <ErrorBanner message={error} className="mb-4" /> : null}

      <Card className="flex h-[calc(100vh-12rem)] overflow-hidden p-0">
        {/* File tree */}
        <div className="w-64 shrink-0 overflow-y-auto scroll-thin border-r border-line p-2">
          {bootLoading?.files ? (
            <div className="space-y-2 p-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-6 w-full" />
              ))}
            </div>
          ) : !tree || tree.length === 0 ? (
            <EmptyState icon={FolderOpen} message="Workspace is empty." />
          ) : (
            <ul className="text-sm">
              {nested.map((node) => (
                <TreeNode
                  key={node.path}
                  node={node}
                  depth={0}
                  selectedPath={selectedPath}
                  onSelect={openFile}
                />
              ))}
            </ul>
          )}
        </div>

        {/* Editor */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-line px-3">
            <span className="truncate font-mono text-xs text-text-secondary">
              {selectedPath || "No file selected"}
            </span>
            {selectedPath ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-elevated px-2 py-0.5 text-[11px] text-text-muted">
                <Lock className="h-3 w-3" /> Read Only
              </span>
            ) : null}
          </div>
          <div className="relative flex-1">
            {loadingFile ? (
              <div className="absolute inset-0 space-y-2 p-4">
                {[...Array(8)].map((_, i) => (
                  <Skeleton key={i} className="h-4" style={{ width: `${60 + ((i * 7) % 35)}%` }} />
                ))}
              </div>
            ) : selectedPath && content != null ? (
              <Editor
                height="100%"
                theme={theme === "dark" ? "vs-dark" : "light"}
                path={selectedPath}
                language={languageFromPath(selectedPath)}
                value={content}
                options={{
                  readOnly: true,
                  domReadOnly: true,
                  minimap: { enabled: false },
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 13,
                  lineNumbers: "on",
                  scrollBeyondLastLine: false,
                  renderWhitespace: "none",
                  smoothScrolling: true,
                }}
              />
            ) : (
              <EmptyState icon={FileCode} message="Select a file to view its contents." />
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}

function fileIcon(name) {
  if (name.endsWith(".py") || /\.(js|jsx|ts|tsx|json)$/.test(name)) return FileCode
  if (name.endsWith(".md") || name.endsWith(".txt")) return FileText
  return FileIcon
}

function TreeNode({ node, depth, selectedPath, onSelect }) {
  const [open, setOpen] = useState(depth < 1)

  if (node.type === "folder") {
    const Chevron = open ? ChevronDown : ChevronRight
    const FolderGlyph = open ? FolderOpen : Folder
    return (
      <li>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-text-secondary transition-colors hover:bg-elevated hover:text-text-primary"
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          <Chevron className="h-3.5 w-3.5 shrink-0 opacity-60" />
          <FolderGlyph className="h-4 w-4 shrink-0 text-accent" />
          <span className="truncate">{node.name}</span>
        </button>
        {open ? (
          <ul>
            {node.children.map((child) => (
              <TreeNode
                key={child.path}
                node={child}
                depth={depth + 1}
                selectedPath={selectedPath}
                onSelect={onSelect}
              />
            ))}
          </ul>
        ) : null}
      </li>
    )
  }

  const Glyph = fileIcon(node.name)
  const active = selectedPath === node.path
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(node.path)}
        className={cx(
          "flex w-full items-center gap-1.5 rounded px-2 py-1 text-left transition-colors",
          active
            ? "bg-accent/12 text-accent"
            : "text-text-secondary hover:bg-elevated hover:text-text-primary"
        )}
        style={{ paddingLeft: `${depth * 12 + 22}px` }}
      >
        <Glyph className="h-4 w-4 shrink-0 opacity-70" />
        <span className="truncate font-mono text-[13px]">{node.name}</span>
      </button>
    </li>
  )
}
