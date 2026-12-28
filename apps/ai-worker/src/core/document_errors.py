class DocumentProcessingError(Exception):
    """A safe, user-visible ingestion outcome prefixed with a stable code."""

    def __init__(self, code: str, message: str):
        self.code = code
        self.message = message
        super().__init__(f"{code}: {message}")


def error_message(code: str, message: str) -> str:
    return f"{code}: {message}"


SUMMARY_UNAVAILABLE = error_message(
    "SUMMARY_UNAVAILABLE",
    "This file doesn’t have enough readable text. Please upload a different document.",
)

UNSUPPORTED_FILE_TYPE = error_message(
    "UNSUPPORTED_FILE_TYPE",
    "This file type is not supported. Use PDF, Word (.doc/.docx), Excel (.xls/.xlsx), plain text, PNG, or JPEG.",
)

AI_QUEUE_UNAVAILABLE = error_message(
    "AI_QUEUE_UNAVAILABLE",
    "Document summary could not be queued. Please try again later.",
)

EMPTY_DOCUMENT = error_message(
    "EMPTY_DOCUMENT",
    "This PDF is empty.",
)
