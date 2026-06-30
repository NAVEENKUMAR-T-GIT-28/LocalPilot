"""
Prompt construction for the agent loop. One call per step (see
SYSTEM_DESIGN.md §4): the model is given the task, the file tree, the
contents of files judged relevant, and what's happened so far, and must
respond with exactly one JSON object describing the next single file
action — or that the task is done.

Kept deliberately plain: string templates, no templating engine, no
prompt-management abstraction. This is the one place prompt wording lives;
edit here, nowhere else.
"""

import json

RESPONSE_SCHEMA_HINT = """Respond with ONLY a single JSON object, no other text, matching exactly one of these two shapes:

If there is a next file to create, modify, or delete:
{
  "done": false,
  "filename": "relative/path/to/file.ext",
  "action": "create" | "modify" | "delete",
  "reason": "one short sentence explaining why this file, now",
  "content": "the full file content (omit or use empty string for action=delete)"
}

If the task is already fully complete:
{
  "done": true,
  "reason": "one short sentence explaining why the task is complete"
}

Rules:
- Exactly ONE file per response. Never describe more than one file.
- "content" must be the file's COMPLETE content, not a diff or partial snippet.
- "reason" is shown directly to the user — keep it short and plain, not internal reasoning.
- Do not wrap the JSON in markdown code fences. Output raw JSON only."""


def build_relevance_prompt(user_request: str, tree: list[str], history_summary: str) -> list[dict]:
    """A small, separate call: 'which existing files (if any) should you
    look at before deciding the next step?' Kept intentionally cheap —
    it only ever sees filenames, never content."""
    tree_text = "\n".join(tree) if tree else "(workspace is empty)"
    system = (
        "You are selecting which existing files are relevant to read before "
        "deciding the next coding step. Respond with ONLY a JSON object: "
        '{"relevant_files": ["path1", "path2"]} — use an empty list if none '
        "are relevant or the workspace is empty. Pick at most 5 files."
    )
    user = (
        f"Task: {user_request}\n\n"
        f"Current workspace files:\n{tree_text}\n\n"
        f"Progress so far:\n{history_summary or '(nothing yet)'}\n\n"
        "Which files, if any, are relevant to read before deciding the next step?"
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]


def build_step_prompt(
    system_prompt: str,
    user_request: str,
    tree: list[str],
    relevant_contents: dict[str, str],
    history_summary: str,
) -> list[dict]:
    tree_text = "\n".join(tree) if tree else "(workspace is empty)"

    if relevant_contents:
        files_text = "\n\n".join(
            f"--- {path} ---\n{content}" for path, content in relevant_contents.items()
        )
    else:
        files_text = "(no existing files were relevant to this step)"

    user = (
        f"Task: {user_request}\n\n"
        f"Current workspace files:\n{tree_text}\n\n"
        f"Relevant file contents:\n{files_text}\n\n"
        f"Progress so far:\n{history_summary or '(nothing yet — this is the first step)'}\n\n"
        f"{RESPONSE_SCHEMA_HINT}"
    )

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user},
    ]


def summarize_history(history: list[dict]) -> str:
    """Turns prior StepRecords into a short text block for the next
    prompt. Plain text, not JSON — this is what the model reads, not what
    it parses."""
    if not history:
        return ""
    lines = []
    for rec in history:
        if rec.get("done"):
            continue
        status = rec.get("decision") or "pending"
        lines.append(
            f"Step {rec['step_number']}: {rec['action']} {rec['filename']} "
            f"({status}) — {rec['reason']}"
        )
    return "\n".join(lines)


def parse_step_response(raw: str) -> dict:
    """Parses and minimally validates the model's JSON response. Raises
    ValueError on anything that doesn't match the expected single-file
    shape — callers should treat that as a step failure, not crash the
    whole task."""
    text = raw.strip()
    # Be lenient about accidental code fences even though we asked for none.
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()

    data = json.loads(text)

    if not isinstance(data, dict):
        raise ValueError("Model response was not a JSON object")

    if data.get("done") is True:
        return {"done": True, "reason": data.get("reason", "Task complete.")}

    filename = data.get("filename")
    action = data.get("action")
    if not filename or not isinstance(filename, str):
        raise ValueError("Response missing a single string 'filename'")
    if action not in ("create", "modify", "delete"):
        raise ValueError(f"Invalid action: {action!r}")

    return {
        "done": False,
        "filename": filename,
        "action": action,
        "reason": data.get("reason", ""),
        "content": data.get("content", "") if action != "delete" else "",
    }