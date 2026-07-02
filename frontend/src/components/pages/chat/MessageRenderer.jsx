import { MESSAGE_TYPES } from "../../../lib/constants"
import { UserBubble, AssistantBubble } from "./Bubbles"
import { PlannerCard } from "./PlannerCard"
import { ToolCard } from "./ToolCard"
import { ApprovalCard } from "./ApprovalCard"
import { ErrorCard } from "./ErrorCard"
import { SystemCard } from "./SystemCard"

const RENDERERS = {
  [MESSAGE_TYPES.USER]: UserBubble,
  [MESSAGE_TYPES.ASSISTANT]: AssistantBubble,
  [MESSAGE_TYPES.PLANNER]: PlannerCard,
  [MESSAGE_TYPES.TOOL]: ToolCard,
  [MESSAGE_TYPES.APPROVAL]: ApprovalCard,
  [MESSAGE_TYPES.ERROR]: ErrorCard,
  [MESSAGE_TYPES.SYSTEM]: SystemCard,
  // Note: ProgressCard is derived globally and injected directly into the chat stream layout
  // instead of being mapped from a discrete message object.
}

export function MessageRenderer({ message }) {
  // If backend doesn't provide a discrete type, fallback to role for base chat messages.
  const type = message.type || message.role
  const Component = RENDERERS[type]

  if (!Component) {
    console.warn(`No renderer found for message type: ${type}`)
    return null
  }

  return <Component message={message} />
}
