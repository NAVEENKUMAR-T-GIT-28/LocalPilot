# SecureFlow — Local-First AI Coding Assistant

SecureFlow is a modern, privacy-focused AI coding assistant designed for local environments. It combines a professional IDE-like interface with a transparent, human-in-the-loop agent execution model. The system enforces strict firewall rules for all file operations, ensuring the AI never modifies your workspace without explicit consent.

## Architecture

SecureFlow consists of a lightweight Python FastAPI backend and a React (Vite) frontend.

- **Backend (`/backend`)**: Handles local file system access, executes agent workflows using LangGraph and Ollama, and manages WebSocket connections for real-time telemetry.
- **Frontend (`/frontend`)**: A modern React application that renders the conversation timeline, execution state, file explorer, and Monaco editor. It connects to the backend via standard REST for operations and WebSocket for live execution updates.

### High-Level Flow
1. **User Request**: User sends a prompt in the chat.
2. **Agent Planning**: The LangGraph agent running on the backend creates an execution plan.
3. **Execution & Telemetry**: As the agent thinks and acts, real-time events (`planner_decision`, `tool_started`, `tool_finished`) are streamed to the frontend via WebSocket, rendering visually rich "Execution Cards" in the conversation history.
4. **Human-in-the-Loop Approval**: If the agent attempts a protected action (like `write_file`), the backend blocks the execution, queues a `PendingApproval`, and notifies the frontend. The agent pauses until the user approves or rejects the action via the UI.

## Features

- **Local-First Execution**: Works entirely on your local machine. No code leaves your device.
- **Transparent AI Workflow**: The conversation timeline visualizes every step the agent takes, including planning thoughts and tool executions.
- **Strict Security Firewall**: Configurable rules (`Allow`, `Block`, `Pending`) for destructive file operations.
- **Live File Explorer & Monaco Editor**: Browse your workspace and view file contents directly in the app.
- **Real-Time Telemetry**: WebSocket-driven dashboard showing system health, active task status, and audit logs.
- **Command Palette**: Global search (Cmd+K) across your entire workspace.

## Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Zustand, Monaco Editor, Lucide Icons.
- **Backend**: Python 3.10+, FastAPI, LangGraph, Ollama, Uvicorn.
- **Communication**: REST APIs + WebSockets.

## Installation & Development

### 1. Backend Setup
```bash
cd backend
python -m venv venv
source venv/bin/activate  # Or `venv\Scripts\activate` on Windows
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Frontend Setup
```bash
cd frontend
pnpm install
pnpm dev
```

### 3. Requirements
- You must have [Ollama](https://ollama.ai/) installed and running locally on `http://localhost:11434`.
- Pull your preferred model (e.g., `ollama pull qwen2.5:3b`).

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd/Ctrl + K` | Open Workspace Search (Command Palette) |
| `Cmd/Ctrl + B` | Toggle Sidebar |
| `Cmd/Ctrl + L` | Focus Chat Composer |
| `Cmd/Ctrl + Shift + E` | Navigate to Workspace Tab |
| `Cmd/Ctrl + /` | Show Shortcuts |

## Future Roadmap

- Light theme support.
- Multi-agent collaboration workflows.
- Extensible tool plugin system.
- Terminal integration for running tests and commands.

## License

MIT License