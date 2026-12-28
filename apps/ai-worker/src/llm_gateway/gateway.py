from src.llm_gateway.middleware import with_retry
from src.llm_gateway.providers.bedrock_adapter import BedrockAdapter
from src.llm_gateway.registry import resolve_task

_adapter: BedrockAdapter | None = None


def _get_adapter() -> BedrockAdapter:
    global _adapter
    if _adapter is None:
        _adapter = BedrockAdapter()
    return _adapter


def embed(task: str, texts: list[str]) -> list[list[float]]:
    resolve_task(task)
    adapter = _get_adapter()
    return with_retry(lambda: adapter.embed(texts))


def complete(task: str, prompt: str) -> str:
    resolve_task(task)
    adapter = _get_adapter()
    return with_retry(lambda: adapter.complete(prompt))
