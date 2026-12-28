"""Hierarchical map-reduce summarization for supporting documents."""

from __future__ import annotations

import json
import logging
import re

from src.summarization.prompts import (
    build_map_prompt,
    build_reduce_prompt,
    document_language,
)

logger = logging.getLogger(__name__)

# How many source chunks (or partial summaries) per LLM call.
BATCH_SIZE = 6
# Safety cap so a runaway loop cannot burn the account.
MAX_REDUCE_ROUNDS = 8


def summarize(file_name: str, chunks: list[dict]) -> str | None:
    usable = [c for c in chunks if _chunk_text(c).strip()]
    if not usable:
        return None

    language = document_language(usable)
    # Map: summarize each batch of chunks so key facts enter early.
    partials = [
        text
        for batch in _batches(usable, BATCH_SIZE)
        if (text := _summarize_chunk_batch(file_name, batch, language))
    ]
    if not partials:
        return None
    if len(partials) == 1:
        # Single batch already covered the whole doc — one more pass keeps
        # the public "2-4 sentences" shape without inventing new facts.
        return _reduce(file_name, partials, language, final=True)

    return _reduce_until_one(file_name, partials, language)


def _reduce_until_one(
    file_name: str,
    partials: list[str],
    language: str,
) -> str | None:
    current = partials
    for round_idx in range(MAX_REDUCE_ROUNDS):
        if len(current) == 1:
            return current[0]
        # Last round (or few enough to finish): produce the user-facing summary.
        if len(current) <= BATCH_SIZE:
            return _reduce(file_name, current, language, final=True)

        next_level: list[str] = []
        for batch in _batches(current, BATCH_SIZE):
            merged = _reduce(file_name, batch, language, final=False)
            if merged:
                next_level.append(merged)
        if not next_level:
            logger.info(
                "Map-reduce round %s produced no summaries for %s",
                round_idx + 1,
                file_name,
            )
            return None
        current = next_level

    # Exhausted rounds — compress whatever is left into the final shape.
    return _reduce(file_name, current, language, final=True)


def _llm_complete(prompt: str) -> str:
    # Lazy import so unit checks need not pull boto3/Bedrock at import time.
    from src.llm_gateway.gateway import complete

    return complete("CONTRACT_SUMMARIZATION", prompt)


def _summarize_chunk_batch(
    file_name: str,
    batch: list[dict],
    language: str,
) -> str | None:
    return _parse_summary(
        _llm_complete(build_map_prompt(file_name, batch, language))
    )


def _reduce(
    file_name: str,
    partials: list[str],
    language: str,
    *,
    final: bool,
) -> str | None:
    return _parse_summary(
        _llm_complete(
            build_reduce_prompt(file_name, partials, language, final=final)
        )
    )


def _batches(items: list, size: int) -> list[list]:
    if size < 1:
        size = 1
    return [items[i : i + size] for i in range(0, len(items), size)]


def _chunk_text(chunk: dict) -> str:
    return chunk.get("content") or ""


def _parse_summary(raw: str) -> str | None:
    text = (raw or "").strip()
    if not text:
        return None
    try:
        start = text.find("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            parsed = json.loads(text[start : end + 1])
            summary = parsed.get("summary")
            if isinstance(summary, str) and summary.strip():
                return summary.strip()
            return None
    except json.JSONDecodeError:
        logger.warning("summary JSON parse failed")
    cleaned = re.sub(r"^```(?:json)?|```$", "", text, flags=re.I | re.M).strip()
    return cleaned or None
