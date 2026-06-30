"""
Provider registry. Adding a new provider later means writing one new file
in this package and registering it here — nothing else in the app needs
to change.
"""

import config
from llm.base import LLMProvider


_PROVIDERS: dict[str, type[LLMProvider]] = {}


def register(name: str, cls: type[LLMProvider]) -> None:
    """Register a new LLM provider class."""
    _PROVIDERS[name] = cls


def from_settings() -> LLMProvider:
    """Instantiate the active provider based on current settings."""
    settings = config.get_settings()
    name = settings.get("llm_provider", "ollama")
    
    cls = _PROVIDERS.get(name)
    if cls is None:
        raise ValueError(f"Unknown LLM provider: {name!r}")
        
    return cls.from_settings(settings)


# -- Auto-register built-in providers --

from llm.ollama_provider import OllamaProvider

register("ollama", OllamaProvider)