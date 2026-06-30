"""
The only module allowed to touch the workspace filesystem. Every path is
resolved against the current workspace_dir setting and checked to stay
inside it — no '..' traversal out of the sandbox.

Five functions total. No shell execution, no arbitrary commands.
"""

from pathlib import Path

import config

# Skip noisy directories when listing/searching so prompts don't fill up
# with junk the agent shouldn't care about.
IGNORED_DIR_NAMES = {".git", "__pycache__", "node_modules", ".venv", "venv"}


def _workspace_root() -> Path:
    settings = config.get_settings()
    root = Path(__file__).parent.parent / settings["workspace_dir"]
    root.mkdir(parents=True, exist_ok=True)
    return root.resolve()


def _resolve(filename: str) -> Path:
    """Resolve `filename` inside the workspace root; raise if it would
    escape the sandbox."""
    root = _workspace_root()
    candidate = (root / filename).resolve()
    if root not in candidate.parents and candidate != root:
        raise ValueError(f"Path escapes workspace sandbox: {filename!r}")
    return candidate


def list_tree() -> list[str]:
    """Returns a flat, sorted list of file paths relative to the workspace
    root (directories are implied by path separators, not listed
    separately)."""
    root = _workspace_root()
    paths = []
    for p in root.rglob("*"):
        if p.is_file() and not any(part in IGNORED_DIR_NAMES for part in p.parts):
            paths.append(str(p.relative_to(root)))
    return sorted(paths)


def read(filename: str) -> str:
    path = _resolve(filename)
    if not path.exists() or not path.is_file():
        raise FileNotFoundError(f"File not found: {filename}")
    return path.read_text(encoding="utf-8", errors="replace")


def write(filename: str, content: str) -> None:
    path = _resolve(filename)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def delete(filename: str) -> None:
    path = _resolve(filename)
    if path.exists() and path.is_file():
        path.unlink()


def search_files(query: str, max_results: int = 15) -> list[dict]:
    """
    Finds files whose name contains `query`, or whose content contains
    `query`. Returns a list of {"path": str, "match": "filename"|"content",
    "snippet": str|None}, capped at max_results — this is meant to help the
    agent narrow down which files are relevant without reading the whole
    workspace, not to be a full-text search engine.
    """
    if not query.strip():
        return []

    query_lower = query.lower()
    results: list[dict] = []
    root = _workspace_root()

    for rel_path in list_tree():
        if len(results) >= max_results:
            break

        if query_lower in rel_path.lower():
            results.append({"path": rel_path, "match": "filename", "snippet": None})
            continue

        try:
            text = (root / rel_path).read_text(encoding="utf-8", errors="replace")
        except (OSError, UnicodeDecodeError):
            continue

        idx = text.lower().find(query_lower)
        if idx != -1:
            start = max(0, idx - 40)
            end = min(len(text), idx + len(query) + 40)
            snippet = text[start:end].replace("\n", " ")
            results.append({"path": rel_path, "match": "content", "snippet": snippet})

    return results