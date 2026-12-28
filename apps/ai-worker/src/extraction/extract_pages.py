"""Extract pages/chunks: PDF OCR, office via markitdown, images via OCR.

Office paths: docx/xlsx (PK zip → markitdown); xls (OLE → markitdown); doc (markitdown first, else LibreOffice→docx).
"""

import logging
import tempfile

from src.core.document_errors import DocumentProcessingError, error_message
from src.core.file_types import effective_image_name, extension
from src.extraction.legacy_office import doc_to_docx_bytes
from src.extraction.markdown_normalizer import to_markdown
from src.extraction.ocr_router import ocr_image
from src.extraction.page_classifier import is_digital_page, is_garbled_text

logger = logging.getLogger(__name__)


def extract_pages(file_bytes: bytes, file_name: str) -> list[dict]:
    ext = extension(file_name)
    if ext == "pdf":
        return _extract_pdf(file_bytes, file_name)
    if ext in {"png", "jpg", "jpeg"}:
        result = ocr_image(file_bytes, effective_image_name(file_bytes, file_name))
        return [
            {
                "page_number": 1,
                "text": to_markdown(result.text),
                "method": result.method,
                "has_visual_content": True,
                "ocr_issue": result.error_code,
            }
        ]
    if ext in {"txt", "docx", "doc", "xls", "xlsx"}:
        return _office_pages(file_bytes, file_name)
    return []


def _office_pages(file_bytes: bytes, file_name: str) -> list[dict]:
    ext = extension(file_name)
    if ext == "doc":
        pages = _try_markitdown(file_bytes, file_name)
        if pages is None or not _has_extracted_text(pages):
            logger.info(
                "markitdown could not read %s; trying LibreOffice conversion",
                file_name,
            )
            payload = doc_to_docx_bytes(file_bytes)
            base = (file_name or "file.doc").rsplit(".", 1)[0]
            pages = _markitdown(payload, f"{base}.docx")
        return _with_office_meta(pages)
    return _with_office_meta(_markitdown(file_bytes, file_name))


def _with_office_meta(pages: list[dict]) -> list[dict]:
    return [
        {**page, "has_visual_content": False, "ocr_issue": None} for page in pages
    ]


def _has_extracted_text(pages: list[dict]) -> bool:
    return any((page.get("text") or "").strip() for page in pages)


def _try_markitdown(file_bytes: bytes, file_name: str) -> list[dict] | None:
    try:
        return _markitdown(file_bytes, file_name)
    except DocumentProcessingError:
        return None


def _extract_pdf(file_bytes: bytes, file_name: str) -> list[dict]:
    import pymupdf as fitz

    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as error:
        raise DocumentProcessingError(
            "INVALID_PDF", "The uploaded PDF is corrupt or unreadable."
        ) from error
    if doc.needs_pass:
        doc.close()
        raise DocumentProcessingError(
            "PDF_PASSWORD_PROTECTED", "Password-protected PDFs cannot be processed."
        )
    pages: list[dict] = []
    for i, page in enumerate(doc):
        digital = page.get_text("text").strip()
        has_visual_content = bool(page.get_images(full=True))
        garbled = is_garbled_text(digital)
        if is_digital_page(digital):
            pages.append(
                {
                    "page_number": i + 1,
                    "text": to_markdown(digital),
                    "method": "digital",
                    "has_visual_content": has_visual_content,
                    "ocr_issue": None,
                }
            )
        elif has_visual_content or garbled:
            pix = page.get_pixmap(dpi=300)
            result = ocr_image(pix.tobytes("png"), file_name)
            pages.append(
                {
                    "page_number": i + 1,
                    "text": to_markdown(result.text or digital),
                    "method": result.method if result.text else ("garbled-digital" if garbled else "digital-short"),
                    "has_visual_content": has_visual_content or garbled,
                    "ocr_issue": result.error_code if not digital or garbled else None,
                }
            )
        else:
            pages.append(
                {
                    "page_number": i + 1,
                    "text": to_markdown(digital),
                    "method": "digital-short" if digital else "blank",
                    "has_visual_content": False,
                    "ocr_issue": None,
                }
            )
    doc.close()
    return pages


def classify_extraction_outcome(pages: list[dict]) -> tuple[str, str | None]:
    """Return empty, failed, or ready plus a persisted user-safe warning/error."""
    text_found = any((page.get("text") or "").strip() for page in pages)
    issues = [page["ocr_issue"] for page in pages if page.get("ocr_issue")]
    scanned_without_text = any(
        page.get("has_visual_content") and not (page.get("text") or "").strip()
        for page in pages
    )
    if text_found:
        if issues:
            return (
                "ready",
                error_message(
                    "PARTIAL_EXTRACTION",
                    f"Some scanned pages could not be read ({issues[0]}).",
                ),
            )
        if scanned_without_text:
            return (
                "ready",
                "PARTIAL_EXTRACTION: Some scanned pages contained no extractable text.",
            )
        return "ready", None
    if issues:
        return "failed", error_message(issues[0], "OCR is unavailable for scanned pages.")
    if scanned_without_text:
        return (
            "failed",
            "OCR_NO_TEXT_DETECTED: No extractable text found in scanned pages.",
        )
    return "empty", None


def _markitdown(file_bytes: bytes, file_name: str) -> list[dict]:
    ext = extension(file_name) or "txt"
    if ext == "txt":
        text = file_bytes.decode("utf-8", errors="replace")
        return [{"page_number": 1, "text": to_markdown(text), "method": "text"}]
    try:
        from markitdown import MarkItDown

        md = MarkItDown()
        with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=True) as tmp:
            tmp.write(file_bytes)
            tmp.flush()
            result = md.convert(tmp.name)
        return [
            {
                "page_number": 1,
                "text": to_markdown(result.text_content or ""),
                "method": "markitdown",
            }
        ]
    except Exception as error:
        logger.exception("markitdown failed for %s", file_name)
        raise DocumentProcessingError(
            "DOCUMENT_CONVERSION_FAILED", "The uploaded document could not be converted to text."
        ) from error
