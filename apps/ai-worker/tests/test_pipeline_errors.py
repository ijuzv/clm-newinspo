from unittest.mock import patch

from src.core.document_errors import (
    AI_QUEUE_UNAVAILABLE,
    SUMMARY_UNAVAILABLE,
    error_message,
)
from src.core.file_types import unsupported_file_error
from src.summarization.prompts import (
    FOCUS,
    build_map_prompt,
    build_reduce_prompt,
)
from src.summarization.summarizer import BATCH_SIZE, _batches, summarize


def test_summary_unavailable_message():
    assert SUMMARY_UNAVAILABLE.startswith("SUMMARY_UNAVAILABLE:")
    assert "doesn’t have enough readable text" in SUMMARY_UNAVAILABLE


def test_unsupported_file_error_includes_extension():
    msg = unsupported_file_error("clip.mp4", "video/mp4")
    assert msg.startswith("UNSUPPORTED_FILE_TYPE:")
    assert "mp4" in msg.lower()


def test_ai_queue_unavailable_message():
    assert AI_QUEUE_UNAVAILABLE.startswith("AI_QUEUE_UNAVAILABLE:")


def test_error_message_format():
    assert error_message("CODE", "Human text") == "CODE: Human text"


def test_mark_failed_clears_checksum_in_sql():
    from src.db import documents_repo

    source = documents_repo.mark_failed.__code__.co_consts
    joined = " ".join(str(part) for part in source if isinstance(part, str))
    assert '"checksumSha256" = NULL' in joined


def test_effective_image_name_sniffs_jpeg_as_png():
    from src.core.file_types import effective_image_name

    jpeg = b"\xff\xd8\xff" + b"\x00" * 16
    assert effective_image_name(jpeg, "ar cover letter.png").endswith(".jpg")


def test_ocr_engine_params_v6_en_v5_ar():
    from src.extraction.ocr_router import _AR_PARAMS, _EN_PARAMS, _build_engine_params

    assert _EN_PARAMS["Det.ocr_version"] == "PP-OCRv6"
    assert _EN_PARAMS["Rec.model_type"] == "small"
    assert _AR_PARAMS["Rec.ocr_version"] == "PP-OCRv5"

    en = _build_engine_params(False)
    ar = _build_engine_params(True)
    try:
        from rapidocr import ModelType, OCRVersion

        assert en["Det.ocr_version"] == OCRVersion.PPOCRV6
        assert en["Rec.model_type"] == ModelType.SMALL
        assert ar["Rec.ocr_version"] == OCRVersion.PPOCRV5
        assert ar["Rec.model_type"] == ModelType.MOBILE
    except ImportError:
        assert en == _EN_PARAMS
        assert ar == _AR_PARAMS


def test_needs_arabic_after_garbled_english_ocr():
    from src.extraction.ocr_router import (
        _en_ocr_failed,
        _is_suspicious_ocr_output,
        _needs_arabic,
        _should_try_arabic,
        is_arabic_filename,
    )

    assert _needs_arabic("")
    assert _needs_arabic("short")
    assert not _needs_arabic("هذا نص عربي طويل بما فيه الكفاية لاعتباره عربيًا")
    assert _needs_arabic("§§§▓▓▒▒░░" * 10)
    assert _needs_arabic("00000000000000000000")
    assert not _needs_arabic(
        "This is a valid digital extraction with enough readable content for trust."
    )
    assert _is_suspicious_ocr_output("00000000000000000000")
    assert _is_suspicious_ocr_output("12345678901234567890")
    assert not _is_suspicious_ocr_output(
        "This is a valid digital extraction with enough readable content for trust."
    )
    assert _en_ocr_failed("", None)
    assert _en_ocr_failed("   ", None)
    assert _en_ocr_failed("hello", "OCR_RUNTIME_ERROR")
    assert not _en_ocr_failed("hello", None)
    assert _should_try_arabic("", en_failed=True)
    assert not _should_try_arabic(
        "This is a valid digital extraction with enough readable content for trust.",
        en_failed=False,
    )
    assert _should_try_arabic(
        "This is a valid digital extraction with enough readable content for trust.",
        en_failed=False,
        file_name="ar.pdf",
    )
    assert _should_try_arabic(
        "This is a valid digital extraction with enough readable content for trust.",
        en_failed=False,
        file_name="ar cover letter.png",
    )
    assert is_arabic_filename("ar.pdf")
    assert is_arabic_filename("ar2.jpg")
    assert is_arabic_filename("ar cover letter.png")
    assert is_arabic_filename("agreement_ar.pdf")
    assert is_arabic_filename("contract-ar.pdf")
    assert not is_arabic_filename("contract.pdf")
    assert not is_arabic_filename("article.pdf")


def _summary_chunks(n: int) -> list[dict]:
    return [
        {
            "pageNumber": i + 1,
            "content": (
                f"Clause {i + 1}: party Acme owes USD {1000 + i} "
                f"by 2026-09-{i + 1:02d}."
            ),
        }
        for i in range(n)
    ]


def test_map_reduce_batches_and_focus_prompts():
    assert _batches([1, 2, 3, 4, 5], 2) == [[1, 2], [3, 4], [5]]
    assert _batches([1, 2, 3], 6) == [[1, 2, 3]]

    map_prompt = build_map_prompt("doc.pdf", _summary_chunks(2), "English")
    reduce_prompt = build_reduce_prompt(
        "doc.pdf",
        ["Partial A with dates.", "Partial B with parties."],
        "English",
        final=False,
    )
    final_prompt = build_reduce_prompt(
        "doc.pdf",
        ["Merged partial."],
        "English",
        final=True,
    )
    assert FOCUS in map_prompt
    assert FOCUS in reduce_prompt
    assert FOCUS in final_prompt
    assert "key dates" in map_prompt.lower()
    assert "2-4 sentences" in final_prompt
    assert "3-6 sentences" in map_prompt


def test_map_reduce_short_and_long_docs():
    calls: list[str] = []

    def fake_short(prompt: str) -> str:
        calls.append(prompt)
        if "Partial summaries:" in prompt:
            return '{"summary": "Final: Acme owes USD 1000 by 2026-09-01."}'
        return '{"summary": "Section: Acme owes USD 1000 by 2026-09-01."}'

    with patch("src.summarization.summarizer._llm_complete", side_effect=fake_short):
        result = summarize("short.pdf", _summary_chunks(3))
    assert result and "Acme" in result
    assert len(calls) == 2
    assert "Chunks:" in calls[0]
    assert "Partial summaries:" in calls[1]

    calls.clear()

    def fake_long(prompt: str) -> str:
        calls.append(prompt)
        if "Partial summaries:" in prompt:
            n = prompt.count("[partial ")
            return f'{{"summary": "Merged {n} partials with parties and dates."}}'
        return '{"summary": "Section keeps parties, value, and dates."}'

    with patch("src.summarization.summarizer._llm_complete", side_effect=fake_long):
        result = summarize("long.pdf", _summary_chunks(BATCH_SIZE * 2 + 1))
    assert result and "parties" in result.lower()
    assert len([c for c in calls if "Chunks:" in c]) == 3
    assert all(FOCUS in c for c in calls)

    with patch(
        "src.summarization.summarizer._llm_complete",
        return_value='{"summary": null}',
    ):
        assert summarize("empty-ish.pdf", _summary_chunks(4)) is None

