from src.core.document_errors import DocumentProcessingError
from src.core.file_types import validate_file_content
from src.extraction.extract_pages import classify_extraction_outcome


def test_rejects_empty_upload():
    try:
        validate_file_content(b"", "application/pdf", "empty.pdf")
    except DocumentProcessingError as error:
        assert error.code == "ZERO_BYTE_FILE"
    else:
        raise AssertionError("empty upload should fail validation")


def test_rejects_pdf_name_with_non_pdf_content():
    try:
        validate_file_content(b"not a PDF", "application/pdf", "spoofed.pdf")
    except DocumentProcessingError as error:
        assert error.code == "FILE_CONTENT_TYPE_MISMATCH"
    else:
        raise AssertionError("spoofed PDF should fail validation")


from src.extraction.page_classifier import is_digital_page, is_garbled_text


def test_trusts_long_clean_digital_text():
    text = "This is a valid digital extraction with enough readable content for trust."
    assert is_digital_page(text)
    assert not is_garbled_text(text)


def test_retries_ocr_for_garbled_digital_text():
    garbled = "§§§▓▓▒▒░░" * 10
    assert is_garbled_text(garbled)
    assert not is_digital_page(garbled)


def test_blank_pdf_is_a_completed_empty_outcome():
    outcome = classify_extraction_outcome(
        [{"text": "", "has_visual_content": False, "ocr_issue": None}]
    )
    assert outcome == ("empty", None)


def test_unread_scanned_pdf_is_a_failure_outcome():
    outcome = classify_extraction_outcome(
        [{"text": "", "has_visual_content": True, "ocr_issue": None}]
    )
    assert outcome == ("failed", "OCR_NO_TEXT_DETECTED: No extractable text found in scanned pages.")


def test_mixed_document_keeps_extracted_text_with_warning():
    outcome = classify_extraction_outcome(
        [
            {"text": "Readable contract text", "has_visual_content": False, "ocr_issue": None},
            {"text": "", "has_visual_content": True, "ocr_issue": "OCR_UNAVAILABLE"},
        ]
    )
    assert outcome == (
        "ready",
        "PARTIAL_EXTRACTION: Some scanned pages could not be read (OCR_UNAVAILABLE).",
    )
