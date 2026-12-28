import logging
import re
from dataclasses import dataclass

from src.extraction.page_classifier import is_garbled_text

logger = logging.getLogger(__name__)

_ARABIC_RE = re.compile(r"[\u0600-\u06FF\uFB50-\uFEFF]")

_ocr_en = None
_ocr_ar = None
_rapidocr_attempted = False
_rapidocr_available = False
_rapidocr_error = None

_EN_PARAMS = {
    "Det.lang_type": "en",
    "Rec.lang_type": "en",
    "Det.model_type": "small",
    "Rec.model_type": "small",
    "Det.ocr_version": "PP-OCRv6",
    "Rec.ocr_version": "PP-OCRv6",
}
_AR_PARAMS = {
    "Det.lang_type": "en",
    "Rec.lang_type": "arabic",
    "Rec.model_type": "mobile",
    "Rec.ocr_version": "PP-OCRv5",
}


@dataclass
class OcrResult:
    text: str
    method: str
    error_code: str | None = None


def is_arabic_filename(file_name: str) -> bool:
    name = (file_name or "").lower()
    base = name.rsplit(".", 1)[0] if "." in name else name
    if any(k in name for k in ("arabic", "عربي")):
        return True
    parts = re.split(r"[\s_\.\-]+", base)
    if any(p in {"ar", "ar1", "ar2", "ar3"} or re.match(r"^ar\d*$", p) for p in parts):
        return True
    return False


def _has_arabic(text: str) -> bool:
    return bool(_ARABIC_RE.search(text or ""))


def _arabic_ratio(text: str) -> float:
    stripped = (text or "").strip()
    alpha = [c for c in stripped if c.isalpha() or _ARABIC_RE.match(c)]
    if not alpha:
        return 0.0
    ar = sum(1 for c in alpha if _ARABIC_RE.match(c))
    return ar / len(alpha)


def _is_suspicious_ocr_output(text: str) -> bool:
    """Detect when English OCR produced repetitive digits, symbols, or low-diversity junk on an image."""
    stripped = (text or "").strip()
    if not stripped:
        return True
    cleaned = stripped.replace(" ", "")
    if len(cleaned) >= 10 and len(set(cleaned)) <= 3:
        return True
    alpha = sum(1 for c in cleaned if c.isalpha() or _ARABIC_RE.match(c))
    if len(cleaned) >= 10 and (alpha / len(cleaned)) < 0.2:
        return True
    return False


def _needs_arabic(text: str) -> bool:
    """Run Arabic OCR when EN output is empty, already Arabic, or likely wrong-script garbage."""
    stripped = (text or "").strip()
    if len(stripped) < 20:
        return True
    if _arabic_ratio(stripped) > 0.15:
        return False
    if _is_suspicious_ocr_output(stripped):
        return True
    return is_garbled_text(stripped)


def _en_ocr_failed(en_text: str, error_code: str | None) -> bool:
    """True when the English pass errored or produced no usable text."""
    if error_code:
        return True
    return not (en_text or "").strip()


def _should_try_arabic(
    en_text: str, *, en_failed: bool, file_name: str = ""
) -> bool:
    if en_failed:
        return True
    if is_arabic_filename(file_name):
        return True
    return _needs_arabic(en_text)


def _build_engine_params(arabic: bool) -> dict:
    try:
        from rapidocr import LangDet, LangRec, ModelType, OCRVersion

        if arabic:
            return {
                "Det.lang_type": LangDet.EN,
                "Rec.lang_type": LangRec.ARABIC,
                "Rec.model_type": ModelType.MOBILE,
                "Rec.ocr_version": OCRVersion.PPOCRV5,
            }
        return {
            "Det.lang_type": LangDet.EN,
            "Rec.lang_type": LangRec.EN,
            "Det.model_type": ModelType.SMALL,
            "Rec.model_type": ModelType.SMALL,
            "Det.ocr_version": OCRVersion.PPOCRV6,
            "Rec.ocr_version": OCRVersion.PPOCRV6,
        }
    except ImportError:
        return _AR_PARAMS if arabic else _EN_PARAMS


def _get_engine(arabic: bool):
    global _ocr_en, _ocr_ar, _rapidocr_attempted, _rapidocr_available, _rapidocr_error
    if not _rapidocr_attempted:
        _rapidocr_attempted = True
        try:
            from rapidocr import RapidOCR  # noqa: F401

            _rapidocr_available = True
        except (ImportError, Exception) as err:
            logger.info("rapidocr not available for image OCR: %s", err)
            _rapidocr_available = False
            _rapidocr_error = "OCR_UNAVAILABLE"

    if not _rapidocr_available:
        return None

    try:
        from rapidocr import RapidOCR

        params = _build_engine_params(arabic)
        if arabic:
            if _ocr_ar is None:
                _ocr_ar = RapidOCR(params=params)
            return _ocr_ar
        if _ocr_en is None:
            _ocr_en = RapidOCR(params=params)
        return _ocr_en
    except Exception as err:
        logger.warning("Failed to instantiate RapidOCR engine: %s", err)
        _rapidocr_error = "OCR_RUNTIME_ERROR"
        return None


def _run(engine, img_bytes: bytes) -> str:
    if engine is None:
        return ""
    result = engine(img_bytes)
    if result is None:
        return ""
    txts = getattr(result, "txts", None)
    if txts:
        return "\n".join(str(line) for line in txts if line)
    # ponytail: legacy rapidocr_onnxruntime returns (rows, elapse)
    if isinstance(result, tuple) and result and isinstance(result[0], list):
        rows = result[0]
        return "\n".join(str(row[1]) for row in rows if len(row) > 1)
    return ""


def ocr_image(img_bytes: bytes, file_name: str = "") -> OcrResult:
    """Returns OCR text, method, and optional error code."""
    en_text = ""
    en_error: str | None = None
    ar_hint = is_arabic_filename(file_name)

    # If the filename specifically hints Arabic (e.g. ar.pdf, ar2.jpg, ar cover letter.png),
    # run Arabic OCR directly first.
    if ar_hint:
        try:
            ar_engine = _get_engine(True)
            if ar_engine is not None:
                ar_text = _run(ar_engine, img_bytes)
                if ar_text.strip() and (_has_arabic(ar_text) or len(ar_text.strip()) >= 5):
                    logger.info(
                        "Arabic OCR matched via filename hint '%s' (%d chars)",
                        file_name,
                        len(ar_text.strip()),
                    )
                    return OcrResult(ar_text, "ppocr-v5-ar")
        except Exception as error:
            logger.warning("Arabic OCR initial pass failed for %s: %s", file_name, error)

    # English OCR pass
    try:
        en_engine = _get_engine(False)
        if en_engine is None:
            en_error = _rapidocr_error or "OCR_UNAVAILABLE"
        else:
            try:
                en_text = _run(en_engine, img_bytes)
            except Exception as error:
                logger.warning("English OCR execution failed: %s", error)
                en_error = "OCR_RUNTIME_ERROR"
        en_failed = _en_ocr_failed(en_text, en_error)

        if _should_try_arabic(en_text, en_failed=en_failed, file_name=file_name):
            try:
                ar_text = _run(_get_engine(True), img_bytes)
            except Exception as ar_run_err:
                logger.warning("Arabic OCR execution failed: %s", ar_run_err)
                ar_text = ""

            ar_stripped = ar_text.strip()
            en_stripped = en_text.strip()

            if ar_stripped:
                ar_has_ar = _has_arabic(ar_stripped)
                en_has_ar = _has_arabic(en_stripped)
                # If Arabic OCR detected actual Arabic letters, prefer Arabic OCR
                if ar_has_ar and not en_has_ar:
                    logger.info(
                        "Using Arabic OCR (%d chars) - detected Arabic script",
                        len(ar_stripped),
                    )
                    return OcrResult(ar_text, "ppocr-v5-ar")
                if (
                    en_failed
                    or len(ar_stripped) > len(en_stripped)
                    or _is_suspicious_ocr_output(en_stripped)
                ):
                    logger.info(
                        "Using Arabic OCR (%d chars)%s",
                        len(ar_stripped),
                        " after English failure" if en_failed else "",
                    )
                    return OcrResult(ar_text, "ppocr-v5-ar")

            if en_failed:
                logger.info(
                    "English OCR failed (%s); Arabic pass=%d chars",
                    en_error or "empty",
                    len(ar_stripped),
                )
                return OcrResult(
                    "",
                    "ppocr-v5-ar",
                    en_error or "OCR_NO_TEXT_DETECTED",
                )
            logger.info(
                "Keeping English OCR (%d chars); Arabic pass=%d chars",
                len(en_stripped),
                len(ar_stripped),
            )

        return OcrResult(
            en_text,
            "ppocr-v6-en",
            en_error if en_failed else None,
        )
    except Exception as error:
        logger.warning("OCR execution failed: %s", error)
        try:
            ar_text = _run(_get_engine(True), img_bytes)
            if ar_text.strip():
                logger.info(
                    "Recovered with Arabic OCR (%d chars) after English crash",
                    len(ar_text.strip()),
                )
                return OcrResult(ar_text, "ppocr-v5-ar")
        except Exception as ar_error:
            logger.warning("Arabic OCR fallback failed: %s", ar_error)
        return OcrResult("", "ppocr", "OCR_RUNTIME_ERROR")

