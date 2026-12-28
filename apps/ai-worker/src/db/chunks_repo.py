import json
import uuid


def replace_chunks(conn, document_id: str, chunks: list[dict]) -> None:
    with conn.cursor() as cur:
        cur.execute(
            'DELETE FROM ai."documentChunks" WHERE "documentId" = %s',
            (document_id,),
        )
        for ch in chunks:
            cur.execute(
                """
                INSERT INTO ai."documentChunks" (
                    id, "documentId", "chunkNumber", "pageNumber",
                    content, "tokenCount", metadata
                ) VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb)
                """,
                (
                    str(uuid.uuid4()),
                    document_id,
                    ch["chunk_number"],
                    ch.get("page_number"),
                    ch["content"],
                    len(ch["content"]),
                    json.dumps(ch.get("metadata") or {}),
                ),
            )
    conn.commit()


def load_chunks(conn, document_id: str) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, "chunkNumber", "pageNumber", content
            FROM ai."documentChunks"
            WHERE "documentId" = %s AND "isActive" = true
            ORDER BY "chunkNumber" ASC
            """,
            (document_id,),
        )
        return list(cur.fetchall())


def save_embedding(conn, chunk_id: str, vector: list[float]) -> None:
    literal = "[" + ",".join(str(float(x)) for x in vector) + "]"
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE ai."documentChunks"
            SET embedding = %s::vector, "updatedAt" = now()
            WHERE id = %s
            """,
            (literal, chunk_id),
        )
    conn.commit()
