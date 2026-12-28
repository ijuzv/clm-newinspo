"""Accept a model finding only when it cites evidence that was supplied."""

import json
import re

RESULTS = {"MET", "PARTIAL", "GAP", "INSUFFICIENT_EVIDENCE"}


def parse_json_object(text: str) -> dict | None:
    raw = (text or "").strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?", "", raw).strip()
        raw = re.sub(r"```$", "", raw).strip()
    start = raw.find("{")
    end = raw.rfind("}")
    if start < 0 or end < start:
        return None
    try:
        data = json.loads(raw[start : end + 1])
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def _citations(payload: dict, allowed_chunk_ids: set[str], allowed_field_keys: set[str]) -> list[dict] | None:
    raw = payload.get("citations")
    if raw is None:
        raw = []
    if not isinstance(raw, list):
        return None
    kept: list[dict] = []
    for item in raw:
        if not isinstance(item, dict):
            return None
        chunk_id = str(item.get("chunkId") or "").strip()
        field_key = str(item.get("fieldKey") or "").strip()
        if chunk_id:
            if chunk_id not in allowed_chunk_ids:
                return None
            kept.append({"kind": "chunk", "chunkId": chunk_id})
        elif field_key:
            if field_key not in allowed_field_keys:
                return None
            kept.append({"kind": "field", "fieldKey": field_key})
        else:
            return None
    offered = bool(allowed_chunk_ids or allowed_field_keys)
    if offered and not kept:
        return None
    if not offered and payload.get("result") not in (None, "INSUFFICIENT_EVIDENCE") and "score" not in payload:
        return None
    return kept


def accept_finding(
    payload: dict | None,
    allowed_chunk_ids: set[str],
    allowed_field_keys: set[str],
) -> dict | None:
    if not payload:
        return None
    result = payload.get("result")
    if result not in RESULTS:
        return None
    explanation = payload.get("explanation")
    if not isinstance(explanation, str) or not explanation.strip():
        return None
    citations = _citations(payload, allowed_chunk_ids, allowed_field_keys)
    if citations is None:
        return None
    if not (allowed_chunk_ids or allowed_field_keys) and result != "INSUFFICIENT_EVIDENCE":
        return None
    return {
        "result": result,
        "explanation": explanation.strip(),
        "citations": citations,
    }


def accept_score(
    payload: dict | None,
    allowed_chunk_ids: set[str],
    allowed_field_keys: set[str],
) -> dict | None:
    if not payload:
        return None
    try:
        score = float(payload.get("score"))
    except (TypeError, ValueError):
        return None
    if score < 0 or score > 100:
        return None
    explanation = payload.get("explanation")
    if not isinstance(explanation, str) or not explanation.strip():
        return None
    citations = _citations(
        {**payload, "result": "INSUFFICIENT_EVIDENCE"},
        allowed_chunk_ids,
        allowed_field_keys,
    )
    if citations is None:
        return None
    if not (allowed_chunk_ids or allowed_field_keys):
        return None
    return {
        "score": round(score, 2),
        "explanation": explanation.strip(),
        "citations": citations,
    }


BENEFIT_CAP = 6


def accept_benefits(
    payload: dict | None,
    allowed_chunk_ids: set[str],
    allowed_field_keys: set[str],
) -> list[dict]:
    """Keep cited extras only. Empty and uncited items are dropped. Cap is 6."""
    raw = payload.get("benefits") if isinstance(payload, dict) else None
    if not isinstance(raw, list):
        return []
    kept: list[dict] = []
    for item in raw:
        if len(kept) >= BENEFIT_CAP:
            break
        if not isinstance(item, dict):
            continue
        text = item.get("text")
        if not isinstance(text, str) or not text.strip():
            continue
        citations = _citations(item, allowed_chunk_ids, allowed_field_keys)
        if not citations:
            continue
        kept.append({"text": text.strip(), "citations": citations})
    return kept
