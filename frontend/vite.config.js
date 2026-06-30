import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

// SecureFlow frontend dev server.
// The FastAPI backend runs separately on http://localhost:8000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
})
