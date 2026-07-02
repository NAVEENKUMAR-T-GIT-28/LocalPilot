import { useState } from "react"
import Editor from "@monaco-editor/react"
import { FolderOpen, Lock } from "lucide-react"
import { useStore } from "../../store/useStore"
import { PageHeader } from "../ui/PageHeader"
import { languageFromPath } from "../../lib/utils"
import { FileTree } from "./workspace/FileTree"
import { WorkspaceSearch } from "./workspace/WorkspaceSearch"
import { Group, Panel, Separator } from "react-resizable-panels"
import { Skeleton } from "../ui/Skeleton"

export function Workspace({ bootLoading }) {
  const content = useStore((s) => s.files.content)
  const selectedPath = useStore((s) => s.files.selectedPath)
  const theme = useStore((s) => s.theme)

  const [activeTab, setActiveTab] = useState("files") // "files", "search"

  return (
    <div className="flex h-full flex-col">
      <PageHeader icon={FolderOpen} title="Workspace" subtitle="Browse and explore your workspace files" />

      <div className="flex-1 overflow-hidden mt-4 rounded-xl border border-line shadow-sm">
        <Group direction="horizontal" autoSaveId="secureflow-workspace-layout-v4">
          
          {/* Left Panel: Explorer / Search Tabs */}
          <Panel defaultSize="25%" minSize="20%" maxSize="40%" className="flex flex-col bg-surface">
            {/* Tabs Header */}
            <div className="flex items-center gap-4 px-4 py-2 border-b border-line bg-bg/50">
              <button 
                onClick={() => setActiveTab("files")} 
                className={`text-xs font-medium uppercase tracking-wider ${activeTab === "files" ? "text-accent border-b-2 border-accent" : "text-text-muted hover:text-text-primary"}`}
              >
                Files
              </button>
              <button 
                onClick={() => setActiveTab("search")} 
                className={`text-xs font-medium uppercase tracking-wider ${activeTab === "search" ? "text-accent border-b-2 border-accent" : "text-text-muted hover:text-text-primary"}`}
              >
                Search
              </button>
            </div>
            
            <div className="flex-1 overflow-hidden">
              {activeTab === "files" && <FileTree bootLoading={bootLoading} />}
              {activeTab === "search" && <WorkspaceSearch />}
            </div>
          </Panel>

          <Separator className="w-1 bg-line hover:bg-accent/50 active:bg-accent transition-colors" />

          {/* Right Panel: Editor */}
          <Panel className="flex flex-col relative bg-bg">
            {!selectedPath ? (
              <div className="flex h-full flex-col items-center justify-center text-text-muted">
                <FolderOpen className="h-10 w-10 mb-4 opacity-50" />
                <p className="text-sm">Select a file to view its contents.</p>
              </div>
            ) : content === undefined ? (
              <div className="p-6">
                <Skeleton className="h-4 w-1/3 mb-4" />
                <Skeleton className="h-4 w-1/2 mb-2" />
                <Skeleton className="h-4 w-2/3 mb-2" />
                <Skeleton className="h-4 w-1/4 mb-2" />
              </div>
            ) : (
              <>
                {/* Editor Header */}
                <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-text-primary">
                      {selectedPath}
                    </span>
                    <span className="flex items-center gap-1 rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium uppercase text-accent border border-accent/20">
                      <Lock className="h-3 w-3" /> Read Only
                    </span>
                  </div>
                </div>
                
                {/* Monaco Editor */}
                <div className="flex-1 overflow-hidden relative">
                  <Editor
                    height="100%"
                    language={languageFromPath(selectedPath)}
                    theme={theme === "dark" ? "vs-dark" : "light"}
                    value={content || ""}
                    loading={
                      <div className="flex h-full items-center justify-center">
                        <Skeleton className="h-full w-full" />
                      </div>
                    }
                    options={{
                      readOnly: true,
                      minimap: { enabled: true },
                      scrollBeyondLastLine: false,
                      wordWrap: "on",
                      fontSize: 14,
                      lineNumbers: "on",
                      folding: true,
                      smoothScrolling: true,
                      bracketPairColorization: { enabled: true },
                      stickyScroll: { enabled: true }
                    }}
                  />
                </div>
              </>
            )}
          </Panel>
        </Group>
      </div>
    </div>
  )
}
