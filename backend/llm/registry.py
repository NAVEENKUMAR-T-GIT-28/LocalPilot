"""
Provider factory. v1 only registers "ollama"; adding a new provider later
is one new entry here plus one new file in this package — nothing else in
the app needs to change.
"""

import config
from llm.base import LLMProvider
from llm.ollama_provider import OllamaProvider

PROVIDERS = {
    "ollama": OllamaProvider,
}


def get_provider() -> LLMProvider:
    settings = config.get_settings()
    name = settings.get("llm_provider", "ollama")
    cls = PROVIDERS.get(name)
    if cls is None:
        raise ValueError(f"Unknown LLM provider: {name!r}")

    if name == "ollama":
        return cls(base_url=settings["ollama_url"], model=settings["llm_model"])

    # Future providers will likely need different constructor args
    # (e.g. api_key instead of base_url) — handled here, per-provider,
    # when they're added.
    return cls(base_url=settings.get("ollama_url", ""), model=settings["llm_model"])