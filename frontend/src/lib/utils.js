// Small presentational helpers. None of these create or guess data — they
// only format values that already came from the backend.

export function cx(...parts) {
  return parts.filter(Boolean).join(" ")
}

// "2026-06-30T10:42:18Z" -> "10:42:18" (local time). Returns "—" for nullish.
export function formatTime(iso) {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
}

// Relative "time ago" string for the activity rail's last-update row.
export function timeAgo(iso) {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  const secs = Math.floor((Date.now() - d.getTime()) / 1000)
  if (secs < 5) return "just now"
  if (secs < 60) return `${secs}s ago`
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

// Detect a Monaco language id from a file extension.
export function languageFromPath(path) {
  if (!path) return "plaintext"
  const ext = path.split(".").pop()?.toLowerCase()
  const map = {
    py: "python",
    js: "javascript",
    jsx: "javascript",
    ts: "typescript",
    tsx: "typescript",
    json: "json",
    md: "markdown",
    html: "html",
    css: "css",
    scss: "scss",
    yml: "yaml",
    yaml: "yaml",
    toml: "ini",
    ini: "ini",
    sh: "shell",
    bash: "shell",
    sql: "sql",
    txt: "plaintext",
    env: "ini",
    gitignore: "plaintext",
  }
  return map[ext] || "plaintext"
}

// Turn a flat list of "a/b/c.py" paths into a nested tree for the explorer.
export function buildFileTree(paths) {
  const root = { name: "", path: "", type: "folder", children: {} }
  for (const p of paths) {
    const parts = p.split("/")
    let node = root
    parts.forEach((part, i) => {
      const isFile = i === parts.length - 1
      if (!node.children[part]) {
        node.children[part] = {
          name: part,
          path: parts.slice(0, i + 1).join("/"),
          type: isFile ? "file" : "folder",
          children: {},
        }
      }
      node = node.children[part]
    })
  }

  const toArray = (node) => {
    const children = Object.values(node.children)
    children.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1
      return a.name.localeCompare(b.name)
    })
    return children.map((c) => ({
      ...c,
      children: c.type === "folder" ? toArray(c) : [],
    }))
  }

  return toArray(root)
}
