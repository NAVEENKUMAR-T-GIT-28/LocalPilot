"""
The common interface for all LLM providers (Ollama, OpenAI, Anthropic, etc.).
"""

from abc import ABC, abstractmethod


class LLMProvider(ABC):
    
    @classmethod
    @abstractmethod
    def from_settings(cls, settings: dict) -> "LLMProvider":
        """Instantiate a provider from the global settings dict."""
        raise NotImplementedError

    @abstractmethod
    async def chat(self, messages: list[dict], json_mode: bool = False) -> str:
        """
        Single-turn completion. `messages` is a standard list of
        {"role": "system"|"user"|"assistant", "content": str} dicts.
        """
        raise NotImplementedError

    @abstractmethod
    async def generate(self, prompt: str) -> str:
        """Generate a single completion from a raw prompt string."""
        raise NotImplementedError
        
    @abstractmethod
    async def stream(self, messages: list[dict]):
        """Placeholder for streaming support."""
        raise NotImplementedError

    @abstractmethod
    def supports_tools(self) -> bool:
        """Does this provider support native tool calling?"""
        raise NotImplementedError
        
    @abstractmethod
    def supports_json(self) -> bool:
        """Does this provider support native JSON constrained output?"""
        raise NotImplementedError
        
    @abstractmethod
    def supports_vision(self) -> bool:
        """Does this provider support image inputs?"""
        raise NotImplementedError

    @abstractmethod
    async def list_models(self) -> list[str]:
        """Returns available model names, for populating settings dropdowns."""
        raise NotImplementedError