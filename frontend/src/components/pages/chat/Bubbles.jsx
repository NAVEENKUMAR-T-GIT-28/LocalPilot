import { Bot } from "lucide-react"
import Markdown from "react-markdown"
import { cx } from "../../../lib/utils"

export function UserBubble({ message }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl px-5 py-3.5 text-[15px] leading-relaxed shadow-sm bg-accent text-accent-fg">
        <div className="whitespace-pre-wrap">{message.content}</div>
      </div>
    </div>
  )
}

export function AssistantBubble({ message }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] rounded-2xl px-5 py-3.5 text-[15px] leading-relaxed shadow-sm bg-surface text-text-primary border border-line">
        <div className="prose prose-sm prose-invert max-w-none">
          <Markdown>{message.content}</Markdown>
        </div>
      </div>
    </div>
  )
}
