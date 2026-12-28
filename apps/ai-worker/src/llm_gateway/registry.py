from src.core.config import settings

LLM_TASK_CONFIG = {
    "EMBEDDING_GENERATION": {
        "provider": "bedrock",
        "model": settings.bedrock_embed_model,
    },
    "CONTRACT_SUMMARIZATION": {
        "provider": "bedrock",
        "model": settings.bedrock_summary_model,
    },
    "PROPOSAL_ASSESSMENT": {
        "provider": "bedrock",
        "model": settings.bedrock_summary_model,
    },
}


def resolve_task(task: str) -> dict:
    spec = LLM_TASK_CONFIG.get(task)
    if not spec:
        raise ValueError(f"Unknown LLM task: {task}")
    return spec
