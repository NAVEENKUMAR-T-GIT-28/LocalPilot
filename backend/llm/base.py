"""
The entire surface area the agent orchestrator is allowed to depend on for
talking to an LLM. Adding a new provider (Anthropic, OpenAI, Gemini) later
means writing one new class that implements this interface and registering
it in registry.py — orchestrator.py never imports a concrete provider.
"""

from abc import ABC, abstractmethod


class LLMProvider(ABC):
    @abstractmethod
    async def chat(self, messages: list[dict], json_mode: bool = False) -> str:
        """
        Single-turn completion. `messages` is a standard list of
        {"role": "system"|"user"|"assistant", "content": str} dicts.

        If json_mode is True, the provider should ask the underlying model
        to constrain its output to valid JSON (Ollama: format="json").
        Callers are still responsible for parsing/validating the result.
        """
        raise NotImplementedError

    @abstractmethod
    async def list_models(self) -> list[str]:
        """Returns available model names, for populating the Settings
        model dropdown in the frontend."""
        raise NotImplementedError