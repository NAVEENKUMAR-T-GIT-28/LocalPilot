import { useState } from "react"
import { Bot, Paperclip, Send, Plug } from "lucide-react"
import Markdown from "react-markdown"
import { useStore } from "../../store/useStore"
import { chatService } from "../../services/chatService"
import { cx } from "../../lib/utils"
import { MessageRenderer } from "./chat/MessageRenderer"
import { ProgressCard } from "./chat/ProgressCard"

export function AgentChat() {
  const settings = useStore((s) => s.settings)
  const connection = useStore((s) => s.connection)
  const conversations = useStore((s) => s.conversations)
  const activeConversationId = useStore((s) => s.activeConversationId)

  const activeConv = activeConversationId ? conversations[activeConversationId] : null
  const baseMessages = activeConv?.messages || []
  const liveEvents = useStore((s) => s.liveEvents[activeConversationId]) || []

  const timeline = [...baseMessages, ...liveEvents].sort((a, b) => {
    return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  })

  const [prompt, setPrompt] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)

  const onSend = async () => {
    const text = prompt.trim()
    if (!text || sending) return
    
    setError(null)
    setSending(true)
    
    try {
      const response = await chatService.sendMessage(activeConversationId || "", text)
      
      setPrompt("")
      
      const cid = response.conversation_id
      if (cid && !activeConversationId) {
        useStore.getState().setActiveConversationId(cid)
      }
      

    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      onSend()
    }
  }

  // Header status
  const title = activeConv?.title || (activeConversationId ? "Untitled Conversation" : "New Conversation")
  const model = settings?.llm_model || "unknown model"

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-line bg-surface px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">{title}</h1>
          <div className="mt-1 flex items-center gap-3 text-xs text-text-secondary">
            <span className="flex items-center gap-1.5">
              <Bot className="h-3.5 w-3.5" /> {model}
            </span>
            <span className="flex items-center gap-1.5">
              <Plug className="h-3.5 w-3.5" /> 
              {connection === "connected" ? (
                <span className="text-success">Connected</span>
              ) : (
                <span className="text-warning">Disconnected</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto scroll-thin p-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {timeline.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center pt-20 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 text-accent mb-4">
                <Bot className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-medium text-text-primary mb-2">SecureFlow Assistant</h2>
              <p className="text-sm text-text-secondary max-w-sm">
                I can help you explore, understand, and modify your local workspace. Ask me anything...
              </p>
            </div>
          ) : (
            timeline.map((msg, i) => (
              <MessageRenderer key={msg.id || i} message={msg} />
            ))
          )}
          <ProgressCard />
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-line bg-surface p-4">
        <div className="mx-auto max-w-3xl">
          {error && (
            <div className="mb-3 rounded border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger flex items-center justify-between">
              <span>{error}</span>
            </div>
          )}
          <div className="relative flex flex-col rounded-xl border border-line bg-bg focus-within:border-accent focus-within:ring-1 focus-within:ring-accent transition-all">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything or describe a task..."
              className="w-full resize-none bg-transparent p-4 text-[15px] text-text-primary placeholder:text-text-muted focus:outline-none min-h-[56px] max-h-64 scroll-thin"
              rows={1}
            />
            <div className="flex items-center justify-between p-2">
              <div className="flex items-center gap-1 text-text-muted">
                <button disabled className="p-2 hover:bg-elevated rounded-lg transition-colors cursor-not-allowed opacity-50">
                  <Paperclip className="h-4 w-4" />
                </button>
              </div>
              <button 
                onClick={onSend}
                disabled={!prompt.trim() || sending}
                className="flex items-center justify-center rounded-lg bg-accent p-2 text-accent-fg hover:bg-accent/90 disabled:opacity-50 transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mt-2 text-center text-[11px] text-text-muted">
            Enter to send, Shift + Enter for new line.
          </div>
        </div>
      </div>
    </div>
  )
}
