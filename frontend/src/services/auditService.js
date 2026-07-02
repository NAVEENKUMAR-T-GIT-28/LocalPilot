import { api } from "../lib/api"

export const auditService = {
  getLogs: () => api.getLogs(),
  clearLogs: () => api.clearLogs(),
}
