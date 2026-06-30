# SecureFlow

A lightweight, local, human-in-the-loop AI coding assistant.

SecureFlow takes a coding task, works through a project **one file at a
time**, and routes every file write through a human approval step before
anything touches disk. Everything — model choice, agent behavior, tool
permissions — is configured from the React frontend. No `.env` editing, no
backend redeploys.

This is a portfolio-scale project: one backend process, one frontend, no
database, no message queue, no multi-agent orchestration. The interesting
part is the **approval gate**, not the agent's cleverness.

---

## What it is NOT

To keep scope honest, this project deliberately excludes:

- Multi-agent systems or agent-to-agent communication
- Distributed architecture, event buses, or workflow engines
- A task graph / planner with branching or parallel execution
- Kubernetes, microservices, or any deployment topology beyond "run two
  processes on your laptop"
- A database (state is a single JSON file)
- Cloud LLM calls by default (Ollama only in v1 — see "LLM Providers")

If you came here looking for an Antigravity/OpenHands clone, this is the
simpler cousin: one agent, one file at a time, fully inspectable.

---

## Architecture at a glance

```
┌─────────────────────┐        HTTP + WebSocket           ┌───────────────────────┐
│   React Frontend    │ ◄─────────────────────────────►   │   FastAPI Backend     │
│                     │                                   │                       │
│  Chat               │                                   │  Agent Orchestrator   │
│  File Explorer      │                                   │  (one file at a time) │
│  Code Viewer        │                                   │                       │
│  Approval Center    │                                   │  SecureFlow Firewall  │
│  Settings           │                                   │  (allow/block/pending)│
│  Tool Permissions   │                                   │                       │
│  Audit Log          │                                   │  LLM Provider Layer   │
└─────────────────────┘                                   │   └─ Ollama (v1)      │
                                                          └──────────┬────────────┘
                                                                     │
                                                          ┌──────────▼────────────┐
                                                          │   Local Workspace     │
                                                          │   (sandboxed folder)  │
                                                          └───────────────────────┘
```

See [`SYSTEM_DESIGN.md`](./SYSTEM_DESIGN.md) for the full design: data
models, API contracts, the agent loop step-by-step, and file layout.

---

## Requirements

- Python 3.10+
- Node 18+
- [Ollama](https://ollama.com) running locally with at least one model
  pulled (e.g. `ollama pull qwen2.5:7b`)

---

## Install

```bash
# Backend
cd backend
pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
```

## Run (two terminals)

```bash
# Terminal 1 — Backend
cd backend
uvicorn main:app --reload --port 8000

# Terminal 2 — Frontend
cd frontend
npm run dev
# → open http://localhost:5173
```

The backend serves the API + WebSocket on `:8000`. The frontend dev server
proxies API calls to it. No other setup is required — Ollama URL, model,
workspace path, and tool rules are all configured from the **Settings**
and **Tool Permissions** tabs after you open the app.

---

## Using it

1. **Settings tab** — set your Ollama URL (default `http://localhost:11434`),
   pick a model from the dropdown (populated live from Ollama's
   `/api/tags`), set the workspace folder name, and optionally edit the
   agent's system prompt.
2. **Tool Permissions tab** — set `read_file` / `write_file` / `delete_file`
   to `allow`, `block`, or `pending`. `pending` is what makes an action show
   up in the Approval Center.
3. **Chat tab** — describe the coding task, e.g. "Build a simple Flask todo
   API with in-memory storage." The agent will:
   - read whatever's already in the workspace,
   - decide the single next file to write,
   - generate that file's content,
   - submit it to SecureFlow,
   - wait for you to approve or reject it in the **Approval Center** (or
     auto-proceed if the rule is `allow`),
   - move to the next file, repeating until it decides the task is done.
4. **File Explorer / Code Viewer** — browse the workspace tree and view any
   file's current content as the agent (or you) writes it.
5. **Audit Log** — every check, decision, and write is recorded with a
   timestamp, in order, permanently (until you clear it).

---

## LLM Providers

v1 ships with **Ollama only**, selected and configured entirely from the
Settings tab. The backend talks to Ollama through a small provider
interface (`llm/base.py`) so that adding Anthropic, OpenAI, or Gemini later
means writing one new provider file and registering it — the agent
orchestrator and the rest of the app never change.

---

## Project layout

```
secureflow/
├── README.md
├── SYSTEM_DESIGN.md
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── state.py
│   ├── llm/
│   ├── agent/
│   ├── firewall/
│   ├── routers/
│   ├── ws.py
│   └── storage/
│       └── data.json
└── frontend/
    └── src/
        ├── App.jsx
        ├── api/
        ├── pages/
        └── components/
```