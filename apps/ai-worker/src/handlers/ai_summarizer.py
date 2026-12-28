import logging

from src.core.config import settings
from src.core.document_errors import SUMMARY_UNAVAILABLE
from src.db import chunks_repo, documents_repo
from src.summarization.embedder import embed_texts
from src.summarization.summarizer import summarize

logger = logging.getLogger(__name__)


def handle(body: dict, conn) -> None:
    document_id = body.get("documentId")
    if not document_id:
        return
    existing = documents_repo.find_by_id(conn, document_id)
    if existing and existing["status"] == "completed":
        logger.info("Document %s already completed — skip duplicate AI job", document_id)
        return
    chunks = chunks_repo.load_chunks(conn, document_id)
    if not chunks:
        documents_repo.mark_failed(conn, document_id, SUMMARY_UNAVAILABLE)
        return

    file_name = body.get("originalFileName") or "document"
    summary = summarize(file_name, chunks)
    if not (summary or "").strip():
        logger.info("No summary produced for document %s", document_id)
        documents_repo.mark_failed(conn, document_id, SUMMARY_UNAVAILABLE)
        return

    texts = [c["content"] for c in chunks]
    vectors = embed_texts(texts)
    dims = None
    for chunk, vec in zip(chunks, vectors):
        if vec:
            chunks_repo.save_embedding(conn, str(chunk["id"]), vec)
            dims = len(vec)

    documents_repo.mark_completed(
        conn,
        document_id,
        summary.strip(),
        settings.bedrock_embed_model,
        dims,
    )
