import { api } from "../lib/api"

export const rulesService = {
  getRules: () => api.getRules(),
  updateRules: (partial) => api.updateRules(partial),
}
