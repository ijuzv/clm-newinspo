import hashlib
import logging

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from src.core.config import settings
from src.core.document_errors import DocumentProcessingError

logger = logging.getLogger(__name__)
_s3 = boto3.client("s3")


def download_bytes(file_key: str) -> bytes:
    try:
        obj = _s3.get_object(Bucket=settings.storage_bucket_name, Key=file_key)
        return obj["Body"].read()
    except (ClientError, BotoCoreError, OSError) as error:
        logger.warning("S3 download failed for %s: %s", file_key, error)
        raise DocumentProcessingError(
            "S3_DOWNLOAD_FAILED", "The document file could not be downloaded."
        ) from error


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()
