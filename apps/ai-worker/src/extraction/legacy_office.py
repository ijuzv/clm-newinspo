import logging
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from src.core.document_errors import DocumentProcessingError

logger = logging.getLogger(__name__)

# ponytail: Lambda timeout is 10 min (infra); leave headroom for S3/chunk/enqueue
LIBREOFFICE_CONVERT_TIMEOUT_S = 480

_DOC_CONVERSION_MSG = "The uploaded document could not be converted to text."


def doc_to_docx_bytes(file_bytes: bytes) -> bytes:
    """Convert legacy .doc to .docx via LibreOffice (Lambda Docker image)."""
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        raise DocumentProcessingError(
            "DOCUMENT_CONVERSION_FAILED",
            "Legacy .doc files require LibreOffice conversion; it is not available.",
        )

    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "input.doc"
        src.write_bytes(file_bytes)
        env = {**os.environ, "HOME": tmp}
        try:
            proc = subprocess.run(
                [
                    soffice,
                    "--headless",
                    "--convert-to",
                    "docx",
                    "--outdir",
                    tmp,
                    str(src),
                ],
                capture_output=True,
                text=True,
                timeout=LIBREOFFICE_CONVERT_TIMEOUT_S,
                env=env,
            )
        except subprocess.TimeoutExpired as error:
            logger.warning(
                "LibreOffice doc conversion timed out after %ss",
                LIBREOFFICE_CONVERT_TIMEOUT_S,
            )
            raise DocumentProcessingError(
                "DOCUMENT_CONVERSION_FAILED",
                _DOC_CONVERSION_MSG,
            ) from error
        if proc.returncode != 0:
            logger.warning("LibreOffice doc conversion failed: %s", proc.stderr)
            raise DocumentProcessingError(
                "DOCUMENT_CONVERSION_FAILED",
                _DOC_CONVERSION_MSG,
            )
        out = Path(tmp) / "input.docx"
        if not out.is_file():
            raise DocumentProcessingError(
                "DOCUMENT_CONVERSION_FAILED",
                _DOC_CONVERSION_MSG,
            )
        return out.read_bytes()
