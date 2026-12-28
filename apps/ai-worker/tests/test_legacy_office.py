import subprocess
from unittest.mock import patch

from src.core.document_errors import DocumentProcessingError
from src.extraction.extract_pages import extract_pages
from src.extraction.legacy_office import LIBREOFFICE_CONVERT_TIMEOUT_S, doc_to_docx_bytes

_OLE = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 512


def test_libreoffice_timeout_raises_document_conversion_failed():
    with patch("src.extraction.legacy_office.shutil.which", return_value="/usr/bin/soffice"):
        with patch(
            "src.extraction.legacy_office.subprocess.run",
            side_effect=subprocess.TimeoutExpired(cmd="soffice", timeout=LIBREOFFICE_CONVERT_TIMEOUT_S),
        ):
            try:
                doc_to_docx_bytes(_OLE)
            except DocumentProcessingError as error:
                assert error.code == "DOCUMENT_CONVERSION_FAILED"
                assert "could not be converted to text" in error.message
            else:
                raise AssertionError("TimeoutExpired should become DOCUMENT_CONVERSION_FAILED")


@patch("src.extraction.extract_pages.doc_to_docx_bytes")
@patch("src.extraction.extract_pages._markitdown")
def test_doc_skips_libreoffice_when_markitdown_succeeds(mock_markitdown, mock_libreoffice):
    mock_markitdown.return_value = [
        {"page_number": 1, "text": "Contract terms", "method": "markitdown"},
    ]
    pages = extract_pages(_OLE, "report.doc")
    mock_libreoffice.assert_not_called()
    assert pages[0]["text"] == "Contract terms"


@patch("src.extraction.extract_pages.doc_to_docx_bytes")
@patch("src.extraction.extract_pages._markitdown")
def test_doc_falls_back_to_libreoffice_when_markitdown_is_empty(mock_markitdown, mock_libreoffice):
    mock_markitdown.side_effect = [
        [{"page_number": 1, "text": "", "method": "markitdown"}],
        [{"page_number": 1, "text": "Converted body", "method": "markitdown"}],
    ]
    mock_libreoffice.return_value = b"PK fake docx"
    pages = extract_pages(_OLE, "report.doc")
    mock_libreoffice.assert_called_once_with(_OLE)
    assert mock_markitdown.call_count == 2
    assert pages[0]["text"] == "Converted body"


@patch("src.extraction.extract_pages.doc_to_docx_bytes")
@patch("src.extraction.extract_pages._markitdown")
def test_doc_falls_back_when_markitdown_raises(mock_markitdown, mock_libreoffice):
    mock_markitdown.side_effect = [
        DocumentProcessingError("DOCUMENT_CONVERSION_FAILED", "nope"),
        [{"page_number": 1, "text": "After LO", "method": "markitdown"}],
    ]
    mock_libreoffice.return_value = b"PK fake docx"
    pages = extract_pages(_OLE, "report.doc")
    mock_libreoffice.assert_called_once()
    assert pages[0]["text"] == "After LO"
