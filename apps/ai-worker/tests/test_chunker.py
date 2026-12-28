"""Run: python -m pytest apps/ai-worker/tests -q  (or python apps/ai-worker/tests/test_chunker.py)"""
from src.extraction.chunker import split_chunks
from src.extraction.markdown_normalizer import to_markdown
from src.core.file_types import is_processable


def test_chunker_small():
    assert split_chunks("hello") == ["hello"]


def test_chunker_overlap():
    text = "a" * 2500
    parts = split_chunks(text, size=1000, overlap=100)
    assert len(parts) >= 2


def test_markdown_lists():
    md = to_markdown("• item\nplain")
    assert md.startswith("- ")


def test_file_types():
    assert is_processable("application/pdf", "a.pdf")
    assert not is_processable(None, "a.mp4")


if __name__ == "__main__":
    test_chunker_small()
    test_chunker_overlap()
    test_markdown_lists()
    test_file_types()
    print("ai-worker checks ok")
