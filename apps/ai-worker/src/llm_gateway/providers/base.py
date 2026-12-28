from abc import ABC, abstractmethod


class BaseLlmProvider(ABC):
    @abstractmethod
    def complete(self, prompt: str, *, max_tokens: int = 1024) -> str:
        raise NotImplementedError

    @abstractmethod
    def embed(self, texts: list[str]) -> list[list[float]]:
        raise NotImplementedError
