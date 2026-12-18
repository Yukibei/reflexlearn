from __future__ import annotations

import logging

import asyncpg

from .models import DocumentBody, DocumentStatus


logger = logging.getLogger(__name__)


async def store_document(
    pool: asyncpg.Pool | None, *, doc_id: str, title: str, filename: str, user_id: str,
    tenant_id: str, course_id: str, visibility: str, status: DocumentStatus,
    body: DocumentBody | None = None, indexed_chunks: int = 0, message: str = "",
) -> bool:
    if pool is None:
        return False
    from reflexlearn.data_engineering.parsing import detect_format

    try:
        async with pool.acquire(timeout=5) as conn:
            async with conn.transaction():
                await conn.execute(
                    "INSERT INTO documents(doc_id,title,format,user_id,tenant_id,course_id,visibility,section_count) "
                    "VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(doc_id) DO UPDATE SET "
                    "title=EXCLUDED.title,format=EXCLUDED.format,section_count=EXCLUDED.section_count",
                    doc_id, title, detect_format(filename), user_id, tenant_id, course_id, visibility,
                    len(body.sections) if body else 0,
                )
                await conn.execute(
                    "INSERT INTO document_workspaces(doc_id,body,status,indexed_chunks,message) "
                    "VALUES($1,COALESCE($2::jsonb,'{\"sections\":[]}'),$3,$4,$5) ON CONFLICT(doc_id) DO UPDATE SET "
                    "body=COALESCE($2::jsonb,document_workspaces.body),status=$3,indexed_chunks=$4,message=$5,updated_at=NOW()",
                    doc_id, body.model_dump_json() if body else None, status, indexed_chunks, message,
                )
        return True
    except (asyncpg.PostgresError, OSError, TimeoutError):
        logger.exception("document content persistence failed: %s", doc_id)
        return False
