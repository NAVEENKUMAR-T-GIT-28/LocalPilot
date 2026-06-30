# SecureFlow Backend

SecureFlow is a secure, sandboxed, and agentic backend framework designed for interacting with local codebases using large language models. It enforces human-in-the-loop approvals for sensitive operations and sandboxes all file modifications.

## Architecture Highlights
- **Planner-Executor Separation**: The Planner decides *what* to do next, while the Executor performs the action and communicates with the Firewall.
- **Firewall & Approvals**: Write and Delete operations are intercepted by the Firewall, creating an approval request that pauses execution until explicitly allowed by a human.
- **Event-Driven WebSockets**: Fully asynchronous, non-blocking WebSocket architecture emits structured events (like `tool_started`, `approval_created`, `workspace_updated`) seamlessly.
- **Conversation First**: Every task and message belongs to a persistent conversation history context, allowing for rich, multi-turn AI interactions.

## Key Endpoints
- `POST /api/chat/message`: Main entrypoint for chat interactions.
- `GET /api/workspace/tree`: Returns the current workspace filesystem structure.
- `POST /api/workspace/search`: Search workspace files (indexed in-memory).
- `GET /api/pending`: Lists all pending approvals.
- `POST /api/decide/{check_id}`: Resolves a pending approval (`allow` or `block`).

## Configuration
All configuration and rules are persisted in `storage/data.json` managed via `config.py`.

## Running
```bash
# Start backend
uvicorn main:app --reload --port 8000
```
