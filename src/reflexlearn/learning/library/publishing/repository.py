import asyncpg

from reflexlearn.common.auth import CurrentUser
from ..curriculum.models import LearningUnit
from ..curriculum.units import UNITS
from ..models import LibraryEntry
from .models import CatalogCounts, CatalogPage, ManagedCatalogDetail, ManagedCatalogEntry


def entry_from_catalog(row: asyncpg.Record) -> LibraryEntry:
    return LibraryEntry.model_validate_json(row["metadata"])


async def published_catalog(pool: asyncpg.Pool, tenant_id: str) -> list[LibraryEntry]:
    rows = await pool.fetch(
        "SELECT metadata::text, published_at FROM available_library_catalog "
        "WHERE tenant_id=$1 AND state='published' ORDER BY created_at,resource_id", tenant_id,
    )
    return [entry_from_catalog(row) for row in rows]


async def published_detail(pool: asyncpg.Pool, tenant_id: str, resource_id: str) -> tuple[LibraryEntry, str] | None:
    row = await pool.fetchrow(
        "SELECT metadata::text,content,published_at FROM available_library_catalog "
        "WHERE tenant_id=$1 AND resource_id=$2 AND state='published'", tenant_id, resource_id,
    )
    return (entry_from_catalog(row), row["content"]) if row else None


async def published_units(pool: asyncpg.Pool, tenant_id: str) -> list[LearningUnit]:
    rows = await pool.fetch(
        "SELECT resource_id,unit_ids FROM available_library_catalog WHERE tenant_id=$1 AND state='published' "
        "ORDER BY created_at,resource_id", tenant_id,
    )
    return [unit.model_copy(update={"resource_ids": [row["resource_id"] for row in rows if unit.unit_id in row["unit_ids"]]}) for unit in UNITS]


def managed_entry(row: asyncpg.Record) -> ManagedCatalogEntry:
    return ManagedCatalogEntry(
        resource=entry_from_catalog(row), state=row["state"], version=row["version"],
        unit_ids=row["unit_ids"], updated_at=row["updated_at"], updated_by=row["updated_by"],
        saved_count=row["saved_count"],
    )


async def list_catalog(pool: asyncpg.Pool, user: CurrentUser, query: str, state: str, page: int) -> CatalogPage:
    pattern = "%" + query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    where = "c.tenant_id=$1 AND ($2='' OR c.state=$2) AND (c.metadata->>'title' ILIKE $3 OR c.metadata->>'author' ILIKE $3 OR c.metadata->>'tags' ILIKE $3)"
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction(isolation="repeatable_read", readonly=True):
            counts = await conn.fetch("SELECT state,COUNT(*) AS n FROM library_catalog WHERE tenant_id=$1 GROUP BY state", user.tenant_id)
            total = await conn.fetchval(f"SELECT COUNT(*) FROM library_catalog c WHERE {where}", user.tenant_id, state, pattern)
            rows = await conn.fetch(
                f"SELECT c.metadata::text,c.published_at,c.state,c.version,c.unit_ids,c.updated_at,c.updated_by,(SELECT COUNT(*) FROM resources r WHERE r.tenant_id=c.tenant_id AND r.meta->>'catalog_id'=c.resource_id) AS saved_count "
                f"FROM library_catalog c WHERE {where} ORDER BY c.updated_at DESC,c.resource_id LIMIT 12 OFFSET $4",
                user.tenant_id, state, pattern, (page-1)*12,
            )
    return CatalogPage(items=[managed_entry(row) for row in rows], total=total, page=page,
                       counts=CatalogCounts(**{row["state"]: row["n"] for row in counts}))


async def managed_detail(pool: asyncpg.Pool, user: CurrentUser, resource_id: str) -> ManagedCatalogDetail | None:
    row = await pool.fetchrow(
        "SELECT c.*,c.metadata::text AS metadata,(SELECT COUNT(*) FROM resources r WHERE r.tenant_id=c.tenant_id AND r.meta->>'catalog_id'=c.resource_id) AS saved_count "
        "FROM library_catalog c WHERE c.tenant_id=$1 AND c.resource_id=$2", user.tenant_id, resource_id,
    )
    return ManagedCatalogDetail(**managed_entry(row).model_dump(), content=row["content"]) if row else None
