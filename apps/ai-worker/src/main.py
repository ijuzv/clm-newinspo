import json
import logging
import os

from src.core.db import get_connection
from src.db import documents_repo
from src.handlers import ai_summarizer, document_processor

logger = logging.getLogger()
logger.setLevel(logging.INFO)

AI_QUEUE_HINT = os.environ.get("AI_PROCESSING_QUEUE_URL", "")


def handler(event, _context):
    records = event.get("Records") or []
    conn = get_connection()
    try:
        for record in records:
            body = _parse_body(record.get("body") or "{}")
            if body.get("kind") == "guide_article_embed":
                from src.handlers import guide_article_embed

                try:
                    # Own connection when message carries a tenant secret.
                    guide_article_embed.handle(body, None if body.get("secretArn") else conn)
                except Exception:
                    logger.exception(
                        "Failed guide article embed %s", body.get("guideArticleId")
                    )
            elif body.get("kind") == "proposal_assessment":
                from src.handlers import proposal_assessment

                try:
                    proposal_assessment.handle(body, conn)
                except Exception:
                    logger.exception(
                        "Failed proposal assessment %s", body.get("proposalId")
                    )
            elif _is_ai_record(record, body):
                try:
                    ai_summarizer.handle(body, conn)
                except Exception:
                    logger.exception("Failed AI processing for document %s", body.get("documentId"))
                    if body.get("documentId"):
                        documents_repo.mark_failed(
                            conn,
                            body["documentId"],
                            "AI_PROCESSING_FAILED: Unable to create embeddings or a summary.",
                        )
            else:
                document_processor.handle(body, conn)
    finally:
        conn.close()
    return {"ok": True}


def _parse_body(raw: str) -> dict:
    data = json.loads(raw)
    if isinstance(data, str):
        return json.loads(data)
    return data


def _is_ai_record(record: dict, body: dict) -> bool:
    if body.get("documentId") and not body.get("files"):
        return True
    arn = record.get("eventSourceARN") or ""
    if AI_QUEUE_HINT and AI_QUEUE_HINT.split("/")[-1] in arn:
        return True
    return False
