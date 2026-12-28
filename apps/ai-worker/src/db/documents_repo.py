import uuid

from src.core.document_errors import EMPTY_DOCUMENT, SUMMARY_UNAVAILABLE
from src.db import chunks_repo

DUPLICATE_DOCUMENT_ERROR = (
    "DUPLICATE_DOCUMENT: An identical completed document already exists."
)


def resolve_contract_id(conn, submission_id: str | None) -> str | None:
    if not submission_id:
        return None
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id
            FROM contracts."contractDetails"
            WHERE "submissionRefId" = %s
              AND "isActive" = true
            LIMIT 1
            """,
            (submission_id,),
        )
        row = cur.fetchone()
    return str(row["id"]) if row else None


def find_completed_by_checksum(conn, checksum: str):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, status, "fileAttachmentId", "checksumSha256",
                   "totalPages", "totalChunks", summary, "processingError",
                   "embeddingDimensions"
            FROM ai.documents
            WHERE "checksumSha256" = %s
              AND status = 'completed'
              AND summary IS NOT NULL
              AND btrim(summary) <> ''
              AND "isActive" = true
              AND "isDeleted" = false
            ORDER BY "processedAt" DESC NULLS LAST
            LIMIT 1
            """,
            (checksum,),
        )
        return cur.fetchone()


def find_terminal_by_checksum(conn, checksum: str):
    """Prior terminal outcome for these bytes (completed w/ or w/o summary, or failed)."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, status, "fileAttachmentId", "checksumSha256",
                   "totalPages", "totalChunks", summary, "processingError",
                   "embeddingDimensions"
            FROM ai.documents
            WHERE "checksumSha256" = %s
              AND status IN ('completed', 'failed')
              AND "isActive" = true
              AND "isDeleted" = false
            ORDER BY
              CASE
                WHEN status = 'completed'
                     AND summary IS NOT NULL
                     AND btrim(summary) <> '' THEN 0
                WHEN status = 'completed' THEN 1
                ELSE 2
              END,
              "processedAt" DESC NULLS LAST
            LIMIT 1
            """,
            (checksum,),
        )
        return cur.fetchone()


def find_by_checksum(conn, checksum: str):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, status, "fileAttachmentId"
            FROM ai.documents
            WHERE "checksumSha256" = %s
              AND "isActive" = true
              AND "isDeleted" = false
            LIMIT 1
            """,
            (checksum,),
        )
        return cur.fetchone()


def find_by_id(conn, document_id: str):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, status
            FROM ai.documents
            WHERE id = %s
              AND "isActive" = true
              AND "isDeleted" = false
            LIMIT 1
            """,
            (document_id,),
        )
        return cur.fetchone()


def find_by_attachment(conn, file_attachment_id: str):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, status
            FROM ai.documents
            WHERE "fileAttachmentId" = %s
              AND "isActive" = true
              AND "isDeleted" = false
            LIMIT 1
            """,
            (file_attachment_id,),
        )
        return cur.fetchone()


def upsert_processing(
    conn,
    file_attachment_id: str,
    checksum: str | None,
    submission_id: str | None = None,
    contract_id: str | None = None,
) -> str:
    existing = find_by_attachment(conn, file_attachment_id)
    if existing:
        doc_id = str(existing["id"])
        chunks_repo.replace_chunks(conn, doc_id, [])
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE ai.documents
                SET status = 'processing',
                    "processingError" = NULL,
                    summary = NULL,
                    "totalPages" = NULL,
                    "totalChunks" = 0,
                    "checksumSha256" = %s,
                    "submissionId" = COALESCE(%s, "submissionId"),
                    "contractId" = COALESCE(%s, "contractId"),
                    "updatedAt" = now()
                WHERE id = %s
                """,
                (checksum, submission_id, contract_id, doc_id),
            )
        conn.commit()
        return doc_id

    doc_id = str(uuid.uuid4())
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO ai.documents (
                id, "fileAttachmentId", "checksumSha256", status,
                "submissionId", "contractId"
            ) VALUES (%s, %s, %s, 'processing', %s, %s)
            """,
            (doc_id, file_attachment_id, checksum, submission_id, contract_id),
        )
    conn.commit()
    return doc_id


def set_checksum(conn, document_id: str, checksum: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai.documents
            SET "checksumSha256" = %s, "updatedAt" = now()
            WHERE id = %s
            """,
            (checksum, document_id),
        )
    conn.commit()


def mark_completed_from_canonical(
    conn,
    document_id: str,
    canonical: dict,
    contract_id: str | None = None,
):
    """Reuse extraction outcome for duplicate bytes — no chunk copy or AI job."""
    summary = (canonical.get("summary") or "").strip()
    if not summary:
        processing_error = (canonical.get("processingError") or "").strip()
        if canonical.get("status") == "completed" and processing_error.startswith(
            "EMPTY_DOCUMENT:"
        ):
            mark_completed_empty_from_canonical(
                conn, document_id, canonical, contract_id
            )
            return
        if canonical.get("status") == "failed" and processing_error:
            mark_terminal_from_canonical(conn, document_id, canonical, contract_id)
            return
        mark_failed(conn, document_id, SUMMARY_UNAVAILABLE)
        return

    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai.documents
            SET status = 'completed',
                "checksumSha256" = NULL,
                "totalPages" = %s,
                "totalChunks" = %s,
                summary = %s,
                "processingError" = %s,
                "embeddingModel" = NULL,
                "embeddingDimensions" = %s,
                "contractId" = COALESCE(%s, "contractId"),
                "processedAt" = now(),
                "updatedAt" = now()
            WHERE id = %s
            """,
            (
                canonical.get("totalPages"),
                canonical.get("totalChunks"),
                summary,
                DUPLICATE_DOCUMENT_ERROR,
                canonical.get("embeddingDimensions"),
                contract_id,
                document_id,
            ),
        )
    conn.commit()


def mark_completed_empty_from_canonical(
    conn,
    document_id: str,
    canonical: dict,
    contract_id: str | None = None,
):
    processing_error = (canonical.get("processingError") or "").strip()
    if not processing_error:
        processing_error = EMPTY_DOCUMENT

    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai.documents
            SET status = 'completed',
                "checksumSha256" = NULL,
                summary = NULL,
                "totalPages" = %s,
                "totalChunks" = 0,
                "processingError" = %s,
                "contractId" = COALESCE(%s, "contractId"),
                "processedAt" = now(),
                "updatedAt" = now()
            WHERE id = %s
            """,
            (
                canonical.get("totalPages") or 0,
                processing_error,
                contract_id,
                document_id,
            ),
        )
    conn.commit()


def mark_terminal_from_canonical(
    conn,
    document_id: str,
    canonical: dict,
    contract_id: str | None = None,
):
    """Copy failed (or other non-summary terminal) outcome without re-processing."""
    processing_error = (canonical.get("processingError") or "").strip()
    if not processing_error:
        mark_failed(conn, document_id, SUMMARY_UNAVAILABLE)
        return

    status = canonical.get("status") or "failed"
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai.documents
            SET status = %s,
                "checksumSha256" = NULL,
                summary = NULL,
                "totalPages" = %s,
                "totalChunks" = 0,
                "processingError" = %s,
                "contractId" = COALESCE(%s, "contractId"),
                "processedAt" = now(),
                "updatedAt" = now()
            WHERE id = %s
            """,
            (
                status,
                canonical.get("totalPages"),
                processing_error[:2000],
                contract_id,
                document_id,
            ),
        )
    conn.commit()


def mark_chunk_ready(
    conn, document_id: str, total_pages: int, total_chunks: int, processing_notice: str | None = None
):
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai.documents
            SET status = 'chunk_ready',
                "totalPages" = %s,
                "totalChunks" = %s,
                "processingError" = %s,
                "updatedAt" = now()
            WHERE id = %s
            """,
            (total_pages, total_chunks, processing_notice, document_id),
        )
    conn.commit()


def mark_completed(conn, document_id: str, summary: str | None, model: str | None, dims: int | None):
    if not (summary or "").strip():
        mark_failed(conn, document_id, SUMMARY_UNAVAILABLE)
        return
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai.documents
            SET status = 'completed',
                summary = %s,
                "embeddingModel" = COALESCE(%s, "embeddingModel"),
                "embeddingDimensions" = COALESCE(%s, "embeddingDimensions"),
                "processedAt" = now(),
                "updatedAt" = now()
            WHERE id = %s
            """,
            (summary.strip(), model, dims, document_id),
        )
    conn.commit()


def mark_completed_empty(conn, document_id: str, total_pages: int):
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai.documents
            SET status = 'completed',
                summary = NULL,
                "totalPages" = %s,
                "totalChunks" = 0,
                "processingError" = %s,
                "processedAt" = now(),
                "updatedAt" = now()
            WHERE id = %s
            """,
            (total_pages, EMPTY_DOCUMENT, document_id),
        )
    conn.commit()


def mark_failed(conn, document_id: str, error: str):
    chunks_repo.replace_chunks(conn, document_id, [])
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai.documents
            SET status = 'failed',
                "processingError" = %s,
                summary = NULL,
                "totalChunks" = 0,
                "checksumSha256" = NULL,
                "processedAt" = now(),
                "updatedAt" = now()
            WHERE id = %s
            """,
            (error[:2000], document_id),
        )
    conn.commit()
