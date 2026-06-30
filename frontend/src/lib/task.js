// Maps backend task.status values onto display tone + label.
// Backend statuses: running | done | stopped | error.

export function taskTone(status) {
  switch (status) {
    case "running":
      return "warning"
    case "done":
      return "success"
    case "error":
      return "danger"
    case "stopped":
      return "neutral"
    default:
      return "neutral"
  }
}

export function taskLabel(status) {
  switch (status) {
    case "running":
      return "In Progress"
    case "done":
      return "Done"
    case "error":
      return "Error"
    case "stopped":
      return "Stopped"
    default:
      return status || "—"
  }
}

export function isRunning(task) {
  return Boolean(task && task.status === "running")
}
