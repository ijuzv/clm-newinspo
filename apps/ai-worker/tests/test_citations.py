"""Run: python apps/ai-worker/tests/test_citations.py"""

from src.assessment.citations import accept_finding


def test_finding_without_cited_chunk_is_rejected():
    allowed = {"chunk-1"}
    rejected = accept_finding(
        {
            "result": "MET",
            "explanation": "The proposal says it is certified.",
            "citations": [],
        },
        allowed,
        set(),
    )
    assert rejected is None

    accepted = accept_finding(
        {
            "result": "MET",
            "explanation": "The proposal says it is certified.",
            "citations": [{"chunkId": "chunk-1"}],
        },
        allowed,
        set(),
    )
    assert accepted is not None
    assert accepted["citations"][0]["chunkId"] == "chunk-1"


if __name__ == "__main__":
    test_finding_without_cited_chunk_is_rejected()
