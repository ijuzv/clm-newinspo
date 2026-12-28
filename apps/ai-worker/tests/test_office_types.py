"""ponytail: self-check for office file type gates. Run: python -m tests.test_office_types"""
from src.core.file_types import is_processable, extension


def _assert(cond: bool, msg: str) -> None:
    if not cond:
        raise AssertionError(msg)


_assert(is_processable("application/msword", "report.doc"), "legacy .doc")
_assert(is_processable(None, "sheet.xlsx"), "xlsx by extension")
_assert(
    is_processable(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "sheet.xlsx",
    ),
    "xlsx mime",
)
_assert(is_processable(None, "legacy.xls"), "legacy xls")
_assert(not is_processable(None, "book.xlsm"), "xlsm still unsupported")
_assert(extension("file.DOC") == "doc", "doc extension")
print("test_office_types ok")
