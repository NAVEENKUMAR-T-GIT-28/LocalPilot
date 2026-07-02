"""
Ollama implementation of LLMProvider. Talks to a local Ollama server over
its REST API. base_url, model, temperature and timeout are read from current
settings at call time.
"""

import httpx

from llm.base import LLMProvider


class OllamaProvider(LLMProvider):
    def __init__(self, base_url: str, model: str, temperature: float, timeout: float):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.temperature = temperature
        self.timeout = timeout

    @classmethod
    def from_settings(cls, settings: dict) -> "OllamaProvider":
        return cls(
            base_url=settings.get("ollama_url", "http://127.0.0.1:11434"),
            model=settings.get("llm_model", "qwen2.5:7b"),
            temperature=float(settings.get("llm_temperature", 0.0)),
            timeout=float(settings.get("llm_timeout", 180.0))
        )

    async def chat(self, messages: list[dict], json_mode: bool = False) -> str:
        payload = {
            "model": self.model,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": self.temperature
            }
        }
        if json_mode:
            payload["format"] = "json"

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            resp = await client.post(f"{self.base_url}/api/chat", json=payload)
            if resp.status_code == 404:
                raise RuntimeError(
                    f"Ollama returned 404 for model '{self.model}'. "
                    "Run `ollama list` to see installed models and update the "
                    "model name in Settings."
                )
            resp.raise_for_status()
            data = resp.json()

        return data.get("message", {}).get("content", "") or ""

    async def generate(self, prompt: str) -> str:
        payload = {
            "model": self.model,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": self.temperature
            }
        }
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            resp = await client.post(f"{self.base_url}/api/generate", json=payload)
            resp.raise_for_status()
            data = resp.json()
            
        return data.get("response", "") or ""

    async def stream(self, messages: list[dict]):
        raise NotImplementedError("Streaming not yet implemented for OllamaProvider")

    def supports_tools(self) -> bool:
        return True

    def supports_json(self) -> bool:
        return True

    def supports_vision(self) -> bool:
        return False

    async def list_models(self) -> list[str]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{self.base_url}/api/tags")
            resp.raise_for_status()
            data = resp.json()

        return [m["name"] for m in data.get("models", [])]