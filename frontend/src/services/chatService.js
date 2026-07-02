import { api } from "../lib/api"

export const chatService = {
  startTask: (requestText) => api.startTask(requestText),
  stopTask: (taskId) => api.stopTask(taskId),
  sendMessage: (conversationId, messageText) =>
    api.sendMessage(conversationId, messageText),
}
