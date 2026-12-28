from src.core.document_errors import DocumentProcessingError, error_message

_OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"

PROCESSABLE_EXT = {"pdf", "txt", "doc", "docx", "xls", "xlsx", "png", "jpg", "jpeg"}
PROCESSABLE_MIME = {
    "application/pdf",
    "text/plain",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/png",
    "image/jpeg",
}


def is_processable(file_type: str | None, file_name: str | None) -> bool:
    mime = (file_type or "").strip().lower()
    if mime in PROCESSABLE_MIME:
        return True
    ext = (file_name or "").rsplit(".", 1)[-1].strip().lower() if file_name else ""
    return ext in PROCESSABLE_EXT


def extension(file_name: str | None) -> str:
    if not file_name or "." not in file_name:
        return ""
    return file_name.rsplit(".", 1)[-1].strip().lower()


def is_jpeg(data: bytes) -> bool:
    return bool(data) and data.startswith(b"\xff\xd8\xff")


def is_png(data: bytes) -> bool:
    return bool(data) and data.startswith(b"\x89PNG\r\n\x1a\n")


def effective_image_name(data: bytes, file_name: str | None) -> str:
    """Prefer magic bytes over a mismatched file extension."""
    stem = (file_name or "image").rsplit(".", 1)[0] or "image"
    if is_jpeg(data):
        return f"{stem}.jpg"
    if is_png(data):
        return f"{stem}.png"
    return file_name or "image.jpg"


def unsupported_file_error(file_name: str | None, file_type: str | None) -> str:
    label = extension(file_name) or (file_type or "unknown").split("/")[-1] or "unknown"
    return error_message(
        "UNSUPPORTED_FILE_TYPE",
        f"File type “{label}” is not supported. Use PDF, Word (.doc/.docx), Excel (.xls/.xlsx), plain text, PNG, or JPEG.",
    )


def validate_file_content(data: bytes, file_type: str | None, file_name: str | None) -> None:
    """Reject empty or spoofed files before a parser/OCR sees them."""
    if not data:
        raise DocumentProcessingError("ZERO_BYTE_FILE", "The uploaded file is empty.")

    ext = extension(file_name)
    header = data[:1024]
    if ext == "pdf" or (file_type or "").lower() == "application/pdf":
        if b"%PDF-" not in header:
            raise DocumentProcessingError(
                "FILE_CONTENT_TYPE_MISMATCH", "The uploaded file is not a valid PDF."
            )
    elif ext == "png":
        if not is_png(data) and not is_jpeg(data):
            raise DocumentProcessingError(
                "FILE_CONTENT_TYPE_MISMATCH", "The uploaded file is not a valid PNG image."
            )
    elif ext in {"jpg", "jpeg"}:
        if not is_jpeg(data):
            raise DocumentProcessingError(
                "FILE_CONTENT_TYPE_MISMATCH", "The uploaded file is not a valid JPEG image."
            )
    elif ext == "doc":
        if not data.startswith(_OLE_MAGIC):
            raise DocumentProcessingError(
                "FILE_CONTENT_TYPE_MISMATCH", "The uploaded file is not a valid Word document."
            )
    elif ext == "xls":
        if not data.startswith(_OLE_MAGIC):
            raise DocumentProcessingError(
                "FILE_CONTENT_TYPE_MISMATCH", "The uploaded file is not a valid Excel spreadsheet."
            )
    elif ext == "docx":
        if not data.startswith(b"PK"):
            raise DocumentProcessingError(
                "FILE_CONTENT_TYPE_MISMATCH", "The uploaded file is not a valid DOCX document."
            )
    elif ext == "xlsx":
        if not data.startswith(b"PK"):
            raise DocumentProcessingError(
                "FILE_CONTENT_TYPE_MISMATCH", "The uploaded file is not a valid Excel spreadsheet."
            )
