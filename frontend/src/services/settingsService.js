import { api } from "../lib/api"

export const settingsService = {
  getSettings: () => api.getSettings(),
  updateSettings: (partial) => api.updateSettings(partial),
  getModels: () => api.getModels(),
}
