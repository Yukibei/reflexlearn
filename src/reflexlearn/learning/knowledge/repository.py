from __future__ import annotations

import hashlib

import asyncpg
from pydantic import TypeAdapter

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.library.models import ResourceMetadata, ResourceSaved
from .models import DocumentBody, DocumentDetail, DocumentEdit, DocumentOverview, DocumentRecord


FIELDS = """
    d.doc_id,d.title,d.course_id,d.format,d.visibility,d.created_at,
    COALESCE(w.status,'unavailable') AS status,
    COALESCE(w.indexed_chunks,0) AS indexed_chunks,
    COALESCE(jsonb_array_length(w.body->'sections'),0) AS section_count,
    COALESCE(w.collection,'') AS collection,COALESCE(w.tags,'[]')::text AS tags_json,
    COALESCE(w.message,'') AS message
"""
TAGS = TypeAdapter(list[str])


def record(row: asyncpg.Record) -> DocumentRecord:
    return DocumentRecord(
        doc_id=row["doc_id"], title=row["title"], course_id=row["course_id"] or "",
        format=row["format"] or "", visibility=row["visibility"], created_at=row["created_at"],
        status=row["status"], indexed_chunks=row["indexed_chunks"], section_count=row["section_count"],
        tags=TAGS.validate_json(row["tags_json"]), collection=row["collection"], message=row["message"],
    )


async def list_documents(pool: asyncpg.Pool, user: CurrentUser) -> DocumentOverview:
    async with pool.acquire(timeout=5) as conn:
        rows = await conn.fetch(
            f"SELECT {FIELDS} FROM documents d LEFT JOIN document_workspaces w USING(doc_id) "
            "WHERE d.user_id=$1 AND d.tenant_id=$2 ORDER BY d.created_at DESC",
            user.user_id, user.tenant_id,
        )
    return DocumentOverview(items=[record(row) for row in rows])


async def get_document(pool: asyncpg.Pool, user: CurrentUser, doc_id: str) -> DocumentDetail | None:
    async with pool.acquire(timeout=5) as conn:
        row = await conn.fetchrow(
            f"SELECT {FIELDS},COALESCE(w.body,'{{\"sections\":[]}}')::text AS body_json,"
            "COALESCE(w.note,'') AS note FROM documents d LEFT JOIN document_workspaces w USING(doc_id) "
            "WHERE d.doc_id=$1 AND d.user_id=$2 AND d.tenant_id=$3",
            doc_id, user.user_id, user.tenant_id,
        )
    if row is None:
        return None
    return DocumentDetail(**record(row).model_dump(),
                          sections=DocumentBody.model_validate_json(row["body_json"]).sections,
                          note=row["note"])


async def edit_document(pool: asyncpg.Pool, user: CurrentUser, doc_id: str, value: DocumentEdit) -> bool:
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction():
            owned = await conn.fetchval(
                "UPDATE documents SET title=$4 WHERE doc_id=$1 AND user_id=$2 AND tenant_id=$3 RETURNING doc_id",
                doc_id, user.user_id, user.tenant_id, value.title,
            )
            if not owned:
                return False
            await conn.execute(
                "INSERT INTO document_workspaces(doc_id,collection,tags) VALUES($1,$2,$3::jsonb) "
                "ON CONFLICT(doc_id) DO UPDATE SET collection=$2,tags=$3::jsonb,updated_at=NOW()",
                doc_id, value.collection, TAGS.dump_json(value.tags).decode(),
            )
    return True


async def save_note(pool: asyncpg.Pool, user: CurrentUser, doc_id: str, note: str) -> bool:
    async with pool.acquire(timeout=5) as conn:
        result = await conn.execute(
            "INSERT INTO document_workspaces(doc_id,note) SELECT doc_id,$4 FROM documents "
            "WHERE doc_id=$1 AND user_id=$2 AND tenant_id=$3 "
            "ON CONFLICT(doc_id) DO UPDATE SET note=$4,updated_at=NOW()",
            doc_id, user.user_id, user.tenant_id, note,
        )
    return result != "INSERT 0 0"


async def save_as_resource(pool: asyncpg.Pool, user: CurrentUser, doc: DocumentDetail) -> ResourceSaved:
    content = "\n\n".join(f"## {section.heading}\n\n{section.text}" for section in doc.sections)
    fingerprint = hashlib.sha256(f"{doc.doc_id}:{content}".encode()).hexdigest()
    meta = ResourceMetadata(
        title=doc.title, source_kind="internal", provider="个人知识库", source_label="上传资料的阅读副本",
        summary=f"来自个人知识库《{doc.title}》，保留原文件章节。", tags=doc.tags,
        origin="knowledge_document", knowledge_doc_id=doc.doc_id,
        version_note="保存时的正文副本；源文件更新后可重新保存新版本。", source_policy="user_provided",
    )
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
                               f"knowledge-resource:{user.tenant_id}:{user.user_id}:{fingerprint}")
            resource_id = await conn.fetchval(
                "SELECT id::text FROM resources WHERE user_id=$1 AND tenant_id=$2 AND meta->>'fingerprint'=$3",
                user.user_id, user.tenant_id, fingerprint,
            )
            if resource_id:
                return ResourceSaved(resource_id=resource_id, duplicate=True)
            resource_id = await conn.fetchval(
                "INSERT INTO resources(user_id,tenant_id,visibility,type,content,meta) "
                "VALUES($1,$2,'private','user_upload',$3,$4::jsonb || jsonb_build_object('fingerprint',$5::text)) "
                "RETURNING id::text", user.user_id, user.tenant_id, content, meta.model_dump_json(), fingerprint,
            )
    return ResourceSaved(resource_id=resource_id)
