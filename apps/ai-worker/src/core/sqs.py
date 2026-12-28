import json
import logging

import boto3

from src.core.config import settings

logger = logging.getLogger(__name__)
_sqs = boto3.client("sqs")


def enqueue_assessment_retry(
    proposal_id: str, rfp_id: str, run_id: str, attempt: int
) -> bool:
    """ponytail: 15 retries * 45s. Upgrade path is a dedicated delay queue."""
    url = settings.ai_processing_queue_url
    if not url:
        logger.warning("AI_PROCESSING_QUEUE_URL unset — skip assessment retry")
        return False
    try:
        _sqs.send_message(
            QueueUrl=url,
            DelaySeconds=45,
            MessageBody=json.dumps(
                {
                    "kind": "proposal_assessment",
                    "proposalId": proposal_id,
                    "rfpId": rfp_id,
                    "runId": run_id,
                    "attempt": attempt,
                }
            ),
        )
        return True
    except Exception:
        logger.exception("Failed to requeue assessment for proposal %s", proposal_id)
        return False


def enqueue_ai_job(document_id: str, file_attachment_id: str) -> bool:
    """Enqueue summarization. Returns False when URL is missing or SQS send fails."""
    url = settings.ai_processing_queue_url
    if not url:
        logger.warning("AI_PROCESSING_QUEUE_URL unset — skip AI enqueue")
        return False
    try:
        _sqs.send_message(
            QueueUrl=url,
            MessageBody=json.dumps(
                {
                    "documentId": document_id,
                    "fileAttachmentId": file_attachment_id,
                }
            ),
        )
        return True
    except Exception:
        logger.exception(
            "Failed to enqueue AI job for document %s", document_id
        )
        return False
