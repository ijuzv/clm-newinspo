from src.llm_gateway.gateway import embed


def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    return embed("EMBEDDING_GENERATION", texts)
