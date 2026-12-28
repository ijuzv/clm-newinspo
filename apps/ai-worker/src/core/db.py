import json
import logging
import os

import boto3
import psycopg2
from psycopg2.extras import RealDictCursor

from src.core.config import settings

logger = logging.getLogger(__name__)
_sm = boto3.client("secretsmanager")


def get_connection():
    return get_connection_with(
        secret_arn=settings.database_secret_arn,
        host=settings.database_host or os.environ.get("DATABASE_HOST"),
    )


def get_connection_with(*, secret_arn: str, host: str | None = None):
    secret = json.loads(
        _sm.get_secret_value(SecretId=secret_arn)["SecretString"]
    )
    return psycopg2.connect(
        host=host or secret.get("host") or settings.database_host or os.environ.get("DATABASE_HOST"),
        dbname=secret.get("dbname") or secret.get("database") or settings.database_name,
        user=secret.get("username"),
        password=secret.get("password"),
        options="-c search_path=ai,forms,public",
        cursor_factory=RealDictCursor,
    )
