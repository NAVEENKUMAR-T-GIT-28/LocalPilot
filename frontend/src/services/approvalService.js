import { api } from "../lib/api"

export const approvalService = {
  getPending: () => api.getPending(),
  decide: (checkId, decision, reason) => api.decide(checkId, decision, reason),
}
