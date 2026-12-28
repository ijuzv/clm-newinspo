"""Embed pending guide article chunks after admin sync."""

from __future__ import annotations

import logging

from src.core.config import settings
from src.core.db import get_connection, get_connection_with
from src.summarization.embedder import embed_texts

logger = logging.getLogger(__name__)


def handle(body: dict, conn=None) -> None:
    article_id = body.get("guideArticleId")
    if not article_id:
        raise ValueError("guide_article_embed requires guideArticleId")

    owns_conn = conn is None
    if owns_conn:
        secret_arn = (body.get("secretArn") or "").strip()
        host = (body.get("databaseHost") or "").strip()
        if secret_arn and (
            secret_arn != settings.database_secret_arn or (host and host != settings.database_host)
        ):
            conn = get_connection_with(secret_arn=secret_arn, host=host or None)
        else:
            conn = get_connection()

    try:
        _embed_article(conn, article_id)
    finally:
        if owns_conn:
            conn.close()


def _embed_article(conn, article_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, content
            FROM ai."guideArticleChunks"
            WHERE "guideArticleId" = %s
              AND "isActive" = true
              AND status IN ('pending', 'failed', 'processing')
            ORDER BY "chunkIndex" ASC
            """,
            (article_id,),
        )
        rows = list(cur.fetchall())

    if not rows:
        logger.info("No pending guide chunks for article %s", article_id)
        return

    ids = [row["id"] for row in rows]
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai."guideArticleChunks"
            SET status = 'processing', "processingError" = NULL, "updatedAt" = now()
            WHERE id = ANY(%s::uuid[])
            """,
            (ids,),
        )
    conn.commit()

    try:
        vectors = embed_texts([row["content"] for row in rows])
    except Exception as err:
        message = str(err)[:1000]
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE ai."guideArticleChunks"
                SET status = 'failed',
                    "processingError" = %s,
                    "updatedAt" = now()
                WHERE id = ANY(%s::uuid[])
                """,
                (message, ids),
            )
        conn.commit()
        raise

    model = settings.bedrock_embed_model
    for row, vector in zip(rows, vectors):
        if not vector:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE ai."guideArticleChunks"
                    SET status = 'failed',
                        "processingError" = %s,
                        "updatedAt" = now()
                    WHERE id = %s
                    """,
                    ("Empty embedding vector", row["id"]),
                )
            continue
        literal = "[" + ",".join(str(float(x)) for x in vector) + "]"
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE ai."guideArticleChunks"
                SET embedding = %s::vector,
                    "embeddingModel" = %s,
                    "embeddingDimensions" = %s,
                    status = 'completed',
                    "processingError" = NULL,
                    "updatedAt" = now()
                WHERE id = %s
                """,
                (literal, model, len(vector), row["id"]),
            )
    conn.commit()
    logger.info("Embedded %s guide chunks for article %s", len(rows), article_id)
