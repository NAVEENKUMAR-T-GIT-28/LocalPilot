import { useState } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"

export function CollapsibleSection({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  
  return (
    <div className="border-b border-line/50 pb-2 mb-2">
      <button 
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wider text-text-muted hover:text-text-primary transition-colors py-1"
      >
        {title}
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>
      {open && <div className="mt-2 space-y-2">{children}</div>}
    </div>
  )
}
