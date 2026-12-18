from uuid import uuid4

import asyncpg
from fastapi import HTTPException
from reflexlearn.learning.recommendation.vector.indexing import sync_resource

from reflexlearn.common.auth import CurrentUser
from reflexlearn.security.audit import AuditEvent, AuditLog
from ..models import LibraryEntry
from ..repository import prepare_resource
from .models import CatalogAction, CatalogInput, ManagedCatalogDetail
from .repository import managed_detail


async def record_action(pool: asyncpg.Pool, user: CurrentUser, action: str, resource_id: str) -> None:
    await AuditLog(pg_pool=pool).record(AuditEvent(
        event_type=f"admin.resource_{action}", user_id=user.user_id, tenant_id=user.tenant_id,
        object_id=resource_id, object_type="library_catalog", status="ok",
    ))


async def save_catalog(
    pool: asyncpg.Pool, user: CurrentUser, value: CatalogInput, resource_id: str | None = None,
    *, new_resource_id: str | None = None,
) -> ManagedCatalogDetail:
    if resource_id and new_resource_id:
        raise ValueError("更新已有资源时不能指定新资源标识")
    resource_key = resource_id or new_resource_id or f"catalog-{uuid4().hex}"
    kind, content, metadata = prepare_resource(value)
    entry = LibraryEntry(
        **metadata.model_dump(exclude={"topic_id", "level", "catalog_id", "origin", "usage_mode", "source_policy", "source_label", "version_note", "published_at"}),
        resource_id=resource_key, catalog_id=resource_key, type=kind, visibility="public",
        topic_id=value.topic_id, level=value.level, origin="editorial", version_note=value.version_note,
        published_at=value.source_published_at.isoformat() if value.source_published_at else "",
        content_preview=value.summary, usage_mode="internal" if not value.href else metadata.usage_mode,
        source_policy="original" if not value.href else metadata.source_policy,
        source_label="本站内容" if not value.href else "编辑收录",
    )
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction():
            if resource_id:
                row = await conn.fetchrow("SELECT state,version FROM library_catalog WHERE tenant_id=$1 AND resource_id=$2 FOR UPDATE", user.tenant_id, resource_key)
                if row is None:
                    raise HTTPException(404, "资料不存在")
                if row["version"] != value.expected_version:
                    raise HTTPException(409, "资料已被更新，请先保留编辑内容并重新读取")
                if row["state"] == "published":
                    raise HTTPException(409, "已发布资料请先下架再编辑")
                await conn.execute(
                    "UPDATE library_catalog SET type=$3,metadata=$4::jsonb,content=$5,unit_ids=$6,state='draft',"
                    "version=version+1,updated_by=$7,updated_at=NOW() WHERE tenant_id=$1 AND resource_id=$2",
                    user.tenant_id, resource_key, kind, entry.model_dump_json(), content, value.unit_ids, user.user_id,
                )
            else:
                await conn.execute(
                    "INSERT INTO library_catalog(tenant_id,resource_id,type,metadata,content,unit_ids,updated_by) "
                    "VALUES($1,$2,$3,$4::jsonb,$5,$6,$7)",
                    user.tenant_id, resource_key, kind, entry.model_dump_json(), content, value.unit_ids, user.user_id,
                )
    await record_action(pool, user, "edit" if resource_id else "create", resource_key)
    saved = await managed_detail(pool, user, resource_key)
    assert saved is not None
    return saved


async def change_catalog_state(pool: asyncpg.Pool, user: CurrentUser, resource_id: str, value: CatalogAction) -> ManagedCatalogDetail:
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction():
            row = await conn.fetchrow("SELECT state,version,metadata::text,content,unit_ids FROM library_catalog WHERE tenant_id=$1 AND resource_id=$2 FOR UPDATE", user.tenant_id, resource_id)
            if row is None:
                raise HTTPException(404, "资料不存在")
            if row["version"] != value.expected_version:
                raise HTTPException(409, "资料状态已变化，请重新读取")
            if value.action == "publish":
                if row["state"] not in {"draft", "withdrawn"}:
                    raise HTTPException(409, "资料已发布")
                entry = LibraryEntry.model_validate_json(row["metadata"])
                CatalogInput(**entry.model_dump(include={"title", "type", "summary", "author", "language", "tags", "href", "estimated_minutes", "topic_id", "level"}), content=row["content"], unit_ids=row["unit_ids"])
            elif row["state"] != "published":
                raise HTTPException(409, "只有已发布资料可以下架")
            await conn.execute(
                "UPDATE library_catalog SET state=$3,version=version+1,updated_by=$4,updated_at=NOW(),"
                "published_at=CASE WHEN $3='published' THEN NOW() ELSE published_at END WHERE tenant_id=$1 AND resource_id=$2",
                user.tenant_id, resource_id, "published" if value.action == "publish" else "withdrawn", user.user_id,
            )
    index_report = await sync_resource(pool, user.tenant_id, resource_id)
    await record_action(pool, user, value.action, resource_id)
    saved = await managed_detail(pool, user, resource_id)
    assert saved is not None
    saved.index_report = index_report
    return saved
