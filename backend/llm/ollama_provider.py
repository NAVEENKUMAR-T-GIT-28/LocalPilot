"""
Ollama implementation of LLMProvider. Talks to a local Ollama server over
its REST API. base_url and model are read from current settings at call
time (passed in by registry.get_provider()) so changing them in the
Settings tab takes effect on the very next request — no restart needed.
"""

import httpx

from llm.base import LLMProvider

# Local Ollama can be slow on bigger models / longer generations; give it
# room rather than timing out mid-generation.
REQUEST_TIMEOUT = 180.0


class OllamaProvider(LLMProvider):
    def __init__(self, base_url: str, model: str):
        self.base_url = base_url.rstrip("/")
        self.model = model

    async def chat(self, messages: list[dict], json_mode: bool = False) -> str:
        payload = {
            "model": self.model,
            "messages": messages,
            "stream": False,
        }
        if json_mode:
            payload["format"] = "json"

        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT) as client:
            resp = await client.post(f"{self.base_url}/api/chat", json=payload)
            resp.raise_for_status()
            data = resp.json()

        return data.get("message", {}).get("content", "") or ""

    async def list_models(self) -> list[str]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{self.base_url}/api/tags")
            resp.raise_for_status()
            data = resp.json()

        return [m["name"] for m in data.get("models", [])]