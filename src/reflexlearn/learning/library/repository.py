from __future__ import annotations

import hashlib
from urllib.parse import urlsplit, urlunsplit

import asyncpg

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.nodes.materials import material_metadata
from reflexlearn.learning.nodes.models import MaterialInput
from .publishing.repository import entry_from_catalog, published_catalog, published_units
from .curriculum.units import TOPICS, UNITS
from .models import CreateResource, LibraryEntry, LibraryOverview, ResourceMetadata, ResourceSaved


async def saved_resource_id(pool: asyncpg.Pool, user: CurrentUser, item: LibraryEntry) -> str:
    saved = await pool.fetchval(
        "SELECT id::text FROM resources WHERE user_id=$1 AND tenant_id=$2 "
        "AND (meta->>'catalog_id'=$3 OR ($4::text<>'' AND meta->>'href'=$4)) "
        "ORDER BY created_at DESC LIMIT 1",
        user.user_id, user.tenant_id, item.resource_id, item.href or "",
    )
    return saved or ""


def metadata_from_row(row: asyncpg.Record) -> ResourceMetadata:
    return ResourceMetadata.model_validate_json(row["metadata"] or "{}")


def entry_from_row(row: asyncpg.Record) -> LibraryEntry:
    meta = metadata_from_row(row)
    values = meta.model_dump()
    values.update(
        resource_id=str(row["id"]), type=row["type"],
        title=meta.title or row["type"], content_preview=meta.summary or row["preview"] or "",
        concept=row["concept"] or "", study_status=row["study_status"] or "unread",
    )
    if not meta.source_kind or (meta.source_kind == "internal" and meta.href):
        values["source_kind"] = "external" if meta.href else "internal"
    return LibraryEntry.model_validate(values)


async def load_library(pool: asyncpg.Pool | None, user: CurrentUser) -> LibraryOverview:
    if pool is None:
        return LibraryOverview(catalog=[], topics=list(TOPICS), units=[unit.model_copy(update={"resource_ids": []}) for unit in UNITS], degraded=["pg:unavailable"])
    catalog = await published_catalog(pool, user.tenant_id)
    units = await published_units(pool, user.tenant_id)
    async with pool.acquire(timeout=5) as conn:
        rows = await conn.fetch(
            "SELECT id,type,meta::text AS metadata,concept,study_status,LEFT(content,220) AS preview "
            "FROM resources WHERE user_id=$1 AND tenant_id=$2 ORDER BY created_at DESC",
            user.user_id, user.tenant_id,
        )
    items = [entry_from_row(row) for row in rows]
    for item in catalog:
        saved = next((owned for owned in items if owned.catalog_id == item.resource_id or (bool(item.href) and owned.href == item.href)), None)
        item.saved_resource_id = saved.resource_id if saved else ""
    return LibraryOverview(catalog=catalog, topics=list(TOPICS), units=units, items=items, total=len(items))


def prepare_resource(value: CreateResource) -> tuple[str, str, ResourceMetadata]:
    external = value.type not in {"doc", "quiz", "code"}
    parts = urlsplit(value.href)
    href = urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path, parts.query, parts.fragment)) if external else ""
    meta = ResourceMetadata(
        title=value.title, source_kind="internal" if not external else "blog" if value.type == "blog" else "public_course" if value.type == "oer" else "external", summary=value.summary, author=value.author, language=value.language,
        tags=value.tags, href=href, provider=parts.hostname or "本站",
        course_id=value.course_id, course_title=value.course_title, chapter_title=value.chapter_title,
        chapter_count=value.chapter_count, access_note=value.access_note,
        published_at=value.source_published_at.isoformat() if value.source_published_at else "",
        source_label="个人添加的外部资料" if external else "个人整理的站内内容",
        estimated_minutes=value.estimated_minutes, origin="user_link" if external else "user_authored",
        source_policy="embed_or_redirect_only" if external else "user_provided",
        usage_mode="redirect" if external else "personal",
    )
    if value.type == "external_video":
        video = material_metadata(MaterialInput(type="external_video", title=value.title, href=href))
        meta.embed_url = video.embed_url
        meta.usage_mode = video.usage_mode
    return value.type, value.content, meta


async def create_resource(pool: asyncpg.Pool, user: CurrentUser, value: CreateResource) -> ResourceSaved:
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction():
            if value.catalog_id:
                published = await conn.fetchrow(
                    "SELECT metadata::text,content,published_at FROM available_library_catalog "
                    "WHERE tenant_id=$1 AND resource_id=$2 AND state='published' FOR SHARE",
                    user.tenant_id, value.catalog_id,
                )
                if published is None:
                    raise ValueError("这份资料不存在或已下架")
                entry = entry_from_catalog(published)
                kind, content = entry.type, published["content"]
                meta = ResourceMetadata.model_validate(entry.model_dump())
            else:
                kind, content, meta = prepare_resource(value)
            fingerprint = hashlib.sha256((meta.href or meta.catalog_id or f"{kind}:{meta.title}:{content}").encode()).hexdigest()
            lock = f"resource:{user.tenant_id}:{user.user_id}:{fingerprint}"
            await conn.execute("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", lock)
            existing = await conn.fetchval(
                "SELECT id::text FROM resources WHERE user_id=$1 AND tenant_id=$2 AND "
                "((meta->>'href'=$3 AND $3<>'') OR (meta->>'fingerprint'=$4) "
                "OR (meta->>'catalog_id'=$5 AND $5<>'')) LIMIT 1",
                user.user_id, user.tenant_id, meta.href, fingerprint, meta.catalog_id,
            )
            if existing:
                return ResourceSaved(resource_id=existing, duplicate=True)
            resource_id = await conn.fetchval(
                "INSERT INTO resources(user_id,tenant_id,visibility,type,content,meta,concept) "
                "VALUES($1,$2,'private',$3,$4,$5::jsonb || jsonb_build_object('fingerprint',$6::text),$7) RETURNING id::text",
                user.user_id, user.tenant_id, kind, content, meta.model_dump_json(), fingerprint, "",
            )
    return ResourceSaved(resource_id=resource_id)


async def save_note(pool: asyncpg.Pool, user: CurrentUser, resource_id: str, note: str) -> bool:
    async with pool.acquire(timeout=5) as conn:
        result = await conn.execute(
            "UPDATE resources SET meta=jsonb_set(COALESCE(meta,'{}'::jsonb),'{learning_note}',to_jsonb($4::text)) "
            "WHERE id::text=$1 AND user_id=$2 AND tenant_id=$3",
            resource_id, user.user_id, user.tenant_id, note,
        )
    return result == "UPDATE 1"
