"""Prompts for document map-reduce summarization."""

FOCUS = (
    "At every pass, prioritize and preserve (when present in the input): "
    "key dates, parties/counterparties, monetary value/amounts, and obligations "
    "(duties, deliverables, penalties, compliance requirements). "
    "Do not drop these facts when compressing."
)

MAP_SYSTEM = f"""You summarize one section of a supporting document for approvers.
It may be a contract, cover letter, government notice, or other business document.
Use only the markdown chunks provided. Do not invent clauses, amounts, dates, or parties.
{FOCUS}
Write in the document's primary language, never the application/UI language.
If the chunks contain coherent readable text, summarize them even when not a contract;
use null only when the supplied chunks are genuinely unreadable or contain no meaningful text.
Return ONLY valid JSON: {{"summary": "3-6 sentences"}} or {{"summary": null}} if unreadable.
Do not mention OCR, AI, chunks, or that this is a partial pass."""

REDUCE_SYSTEM = f"""You merge partial summaries of one supporting document into a tighter summary for approvers.
Use only the partial summaries provided. Do not invent clauses, amounts, dates, or parties.
{FOCUS}
Prefer keeping concrete facts (names, dates, amounts, obligations) over generic wording.
Write in the document's primary language, never the application/UI language.
Return ONLY valid JSON: {{"summary": "3-6 sentences"}} or {{"summary": null}} if the inputs are unreadable.
Do not mention OCR, AI, chunks, or partial passes."""

FINAL_SYSTEM = f"""You produce the final short summary of one supporting document for approvers.
Use only the partial summaries provided. Do not invent clauses, amounts, dates, or parties.
{FOCUS}
Prefer keeping concrete facts (names, dates, amounts, obligations) over generic wording.
Write in the document's primary language, never the application/UI language.
Return ONLY valid JSON: {{"summary": "2-4 sentences"}} or {{"summary": null}} if unreadable.
Do not mention OCR, AI, chunks, or that this is a merge of earlier summaries."""


def document_language(chunks: list[dict]) -> str:
    """Give the model an explicit source-language cue without consulting UI settings."""
    text = "\n".join(_chunk_content(chunk) for chunk in chunks)
    letters = sum(char.isalpha() for char in text)
    arabic_letters = sum("\u0600" <= char <= "\u06ff" for char in text)
    if arabic_letters >= 5 and arabic_letters * 2 >= letters:
        return "Arabic"
    return "the primary language used in the chunks"


def build_map_prompt(file_name: str, chunks: list[dict], language: str) -> str:
    body = "\n\n".join(
        f"[page {_chunk_page(c)}]\n{_chunk_content(c)}" for c in chunks
    )
    return (
        f"{MAP_SYSTEM}\n\nFile: {file_name}\n"
        f"Document primary language: {language}\n\nChunks:\n{body}"
    )


def build_reduce_prompt(
    file_name: str,
    partial_summaries: list[str],
    language: str,
    *,
    final: bool = False,
) -> str:
    system = FINAL_SYSTEM if final else REDUCE_SYSTEM
    body = "\n\n".join(
        f"[partial {i}]\n{text.strip()}"
        for i, text in enumerate(partial_summaries, start=1)
        if text.strip()
    )
    return (
        f"{system}\n\nFile: {file_name}\n"
        f"Document primary language: {language}\n\nPartial summaries:\n{body}"
    )


# Back-compat alias used by older call sites / tests.
def build_prompt(file_name: str, chunks: list[dict]) -> str:
    return build_map_prompt(file_name, chunks, document_language(chunks))


def _chunk_page(chunk: dict) -> str:
    page = chunk.get("pageNumber") or chunk.get("page_number")
    return str(page) if page is not None else "?"


def _chunk_content(chunk: dict) -> str:
    return (chunk.get("content") or "").strip()
