import { api } from "../lib/api"

export const workspaceService = {
  getFiles: () => api.getFiles(),
  getFileContent: (path) => api.getFileContent(path),
  searchWorkspace: (query) => api.searchWorkspace(query),
}
