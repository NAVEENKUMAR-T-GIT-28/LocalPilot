import { api } from "../lib/api"

export const dashboardService = {
  getHealth: () => api.getHealth(),
}
