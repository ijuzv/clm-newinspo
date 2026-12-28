import logging

from src.core.document_errors import AI_QUEUE_UNAVAILABLE, DocumentProcessingError
from src.core.file_types import is_processable, unsupported_file_error, validate_file_content
from src.core.s3 import download_bytes, sha256_hex
from src.core.sqs import enqueue_ai_job
from src.db import chunks_repo, documents_repo
from src.extraction.chunker import split_chunks
from src.extraction.extract_pages import classify_extraction_outcome, extract_pages

logger = logging.getLogger(__name__)


def handle(body: dict, conn) -> None:
    files = body.get("files") or []
    submission_id = body.get("submissionId")
    for f in files:
        try:
            _process_file(f, conn, submission_id)
        except DocumentProcessingError as error:
            logger.info("Document %s failed: %s", f.get("fileAttachmentId"), error)
            doc = documents_repo.find_by_attachment(conn, f.get("fileAttachmentId"))
            if doc:
                documents_repo.mark_failed(conn, str(doc["id"]), str(error))
        except Exception:
            logger.exception("Failed file %s", f.get("fileAttachmentId"))
            doc = documents_repo.find_by_attachment(conn, f.get("fileAttachmentId"))
            if doc:
                from src.core.file_types import extension

                name = f.get("originalFileName") or f.get("fileKey") or ""
                detail = "EXTRACTION_FAILED: Unable to process the document."
                if extension(name) == "doc":
                    detail = (
                        "DOCUMENT_CONVERSION_FAILED: "
                        "The uploaded .doc file could not be converted for processing."
                    )
                documents_repo.mark_failed(conn, str(doc["id"]), detail)


def _mark_unsupported(
    conn,
    file_id: str,
    file_name: str,
    file_type: str | None,
    submission_id: str | None,
    contract_id: str | None,
) -> None:
    existing = documents_repo.find_by_attachment(conn, file_id)
    if existing and existing["status"] == "completed":
        return
    doc_id = documents_repo.upsert_processing(
        conn, file_id, None, submission_id, contract_id
    )
    documents_repo.mark_failed(
        conn, doc_id, unsupported_file_error(file_name, file_type)
    )


def _process_file(f: dict, conn, submission_id: str | None) -> None:
    file_id = f["fileAttachmentId"]
    file_key = f["fileKey"]
    file_name = f.get("originalFileName") or file_key
    file_type = f.get("fileType")
    sub_id = submission_id or f.get("submissionId")
    contract_id = documents_repo.resolve_contract_id(conn, sub_id)

    if not is_processable(file_type, file_name):
        _mark_unsupported(conn, file_id, file_name, file_type, sub_id, contract_id)
        return

    existing_att = documents_repo.find_by_attachment(conn, file_id)
    if existing_att and existing_att["status"] == "completed":
        return

    doc_id = documents_repo.upsert_processing(conn, file_id, None, sub_id, contract_id)
    data = download_bytes(file_key)
    validate_file_content(data, file_type, file_name)
    checksum = sha256_hex(data)

    prior = documents_repo.find_terminal_by_checksum(conn, checksum)
    if prior and str(prior["fileAttachmentId"]) != file_id:
        logger.info(
            "Reusing prior terminal outcome for checksum %s on attachment %s",
            checksum,
            file_id,
        )
        if prior.get("status") == "failed":
            documents_repo.mark_terminal_from_canonical(conn, doc_id, prior, contract_id)
        elif (prior.get("summary") or "").strip():
            documents_repo.mark_completed_from_canonical(conn, doc_id, prior, contract_id)
        else:
            documents_repo.mark_completed_empty_from_canonical(
                conn, doc_id, prior, contract_id
            )
        return

    documents_repo.set_checksum(conn, doc_id, checksum)
    pages = extract_pages(data, file_name)
    outcome, detail = classify_extraction_outcome(pages)
    if outcome == "empty":
        chunks_repo.replace_chunks(conn, doc_id, [])
        documents_repo.mark_completed_empty(conn, doc_id, len(pages))
        return
    if outcome == "failed":
        chunks_repo.replace_chunks(conn, doc_id, [])
        documents_repo.mark_failed(
            conn,
            doc_id,
            detail or "EXTRACTION_FAILED: No text was extracted.",
        )
        return

    chunks = []
    n = 0
    for page in pages:
        for piece in split_chunks(page.get("text") or ""):
            n += 1
            chunks.append(
                {
                    "chunk_number": n,
                    "page_number": page.get("page_number"),
                    "content": piece,
                    "metadata": {"method": page.get("method")},
                }
            )

    if not chunks:
        chunks_repo.replace_chunks(conn, doc_id, [])
        documents_repo.mark_failed(
            conn,
            doc_id,
            "OCR_NO_TEXT_DETECTED: No extractable text found.",
        )
        return

    chunks_repo.replace_chunks(conn, doc_id, chunks)
    documents_repo.mark_chunk_ready(conn, doc_id, len(pages), len(chunks), detail)
    if not enqueue_ai_job(doc_id, file_id):
        documents_repo.mark_failed(conn, doc_id, AI_QUEUE_UNAVAILABLE)
