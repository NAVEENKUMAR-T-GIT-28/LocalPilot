import {
  LayoutDashboard,
  Bot,
  FolderOpen,
  ShieldCheck,
  ScrollText,
  Shield,
  Settings as SettingsIcon,
} from "lucide-react"

// Single source of truth for the sidebar items and their order.
export const NAV_ITEMS = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "agent", label: "Agent", icon: Bot },
  { id: "workspace", label: "Workspace", icon: FolderOpen },
  { id: "approvals", label: "Approvals", icon: ShieldCheck, badge: "pending" },
  { id: "logs", label: "Audit Log", icon: ScrollText },
  { id: "rules", label: "Rules", icon: Shield },
  { id: "settings", label: "Settings", icon: SettingsIcon },
]
