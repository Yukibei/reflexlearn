from pathlib import Path

import asyncpg

from reflexlearn.common.auth import CurrentUser
from .definitions import SITES
from .models import PageSnapshot, SiteKey, SourceItem, SourcePage, SourceStatus, SyncRun


async def ensure_schema(conn: asyncpg.Connection) -> None:
    await conn.execute(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))


def source_item(row: asyncpg.Record) -> SourceItem:
    snapshot = PageSnapshot.model_validate_json(row["snapshot"]) if row["snapshot"] else None
    return SourceItem(
        source=row["source"], href=row["href"], title=row["title"], state=row["state"],
        snapshot=snapshot, resource_id=row["resource_id"], note=row["note"], checked_at=row["checked_at"],
        applied_fingerprint=row["applied_fingerprint"], applied_version=row["applied_version"],
        catalog_state=row["catalog_state"], catalog_version=row["catalog_version"], path=snapshot.path if snapshot else [],
        position=snapshot.position if snapshot else 0,
    )


async def load_items(pool: asyncpg.Pool, tenant: str, source: SiteKey) -> dict[str, SourceItem]:
    rows = await pool.fetch(
        "SELECT s.*,s.snapshot::text AS snapshot,COALESCE(c.state,'') AS catalog_state,COALESCE(c.version,0) AS catalog_version "
        "FROM library_source_items s LEFT JOIN library_catalog c "
        "ON c.tenant_id=s.tenant_id AND c.resource_id=s.resource_id WHERE s.tenant_id=$1 AND s.source=$2",
        tenant, source,
    )
    return {row["href"]: source_item(row) for row in rows}


async def save_item(pool: asyncpg.Pool, tenant: str, item: SourceItem, run_id: str | None) -> None:
    snapshot = item.snapshot
    await pool.execute(
        "INSERT INTO library_source_items "
        "(tenant_id,source,href,title,snapshot,course_id,position,state,resource_id,"
        "applied_fingerprint,applied_version,note,last_seen_run,checked_at) "
        "VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,NOW()) "
        "ON CONFLICT(tenant_id,source,href) DO UPDATE SET "
        "title=EXCLUDED.title,snapshot=EXCLUDED.snapshot,course_id=EXCLUDED.course_id,"
        "position=EXCLUDED.position,state=EXCLUDED.state,resource_id=EXCLUDED.resource_id,"
        "applied_fingerprint=EXCLUDED.applied_fingerprint,applied_version=EXCLUDED.applied_version,"
        "note=EXCLUDED.note,last_seen_run=COALESCE(EXCLUDED.last_seen_run,library_source_items.last_seen_run),"
        "checked_at=NOW()",
        tenant, item.source, item.href, item.title, snapshot.model_dump_json() if snapshot else None,
        snapshot.value.course_id if snapshot else "", item.position, item.state, item.resource_id,
        item.applied_fingerprint, item.applied_version, item.note[:1000], run_id,
    )


async def save_run(pool: asyncpg.Pool, user: CurrentUser, run: SyncRun) -> None:
    await pool.execute(
        "INSERT INTO library_source_runs(tenant_id,run_id,source,report,started_by) VALUES($1,$2,$3,$4::jsonb,$5) "
        "ON CONFLICT(tenant_id,run_id) DO UPDATE SET report=EXCLUDED.report,updated_at=NOW()",
        user.tenant_id, run.run_id, run.source, run.model_dump_json(), user.user_id,
    )


async def source_statuses(pool: asyncpg.Pool, user: CurrentUser) -> list[SourceStatus]:
    result: list[SourceStatus] = []
    for site in SITES.values():
        counts = await pool.fetchrow(
            "SELECT COUNT(*) AS total,COUNT(*) FILTER(WHERE c.state='published' AND s.state<>'missing') AS published,"
            "COUNT(*) FILTER(WHERE s.state='changed') AS changed,COUNT(*) FILTER(WHERE s.state='missing') AS missing,"
            "COUNT(*) FILTER(WHERE s.state='error') AS errors FROM library_source_items s "
            "LEFT JOIN library_catalog c ON c.tenant_id=s.tenant_id AND c.resource_id=s.resource_id "
            "WHERE s.tenant_id=$1 AND s.source=$2", user.tenant_id, site.key,
        )
        report = await pool.fetchval(
            "SELECT report::text FROM library_source_runs WHERE tenant_id=$1 AND source=$2 "
            "ORDER BY updated_at DESC LIMIT 1", user.tenant_id, site.key,
        )
        result.append(SourceStatus(
            key=site.key, name=site.name, href=site.origin + ("/AIInfraGuide/" if site.key == "aiinfraguide" else "/"),
            total=counts["total"], published=counts["published"], changed=counts["changed"],
            missing=counts["missing"], errors=counts["errors"],
            last_run=SyncRun.model_validate_json(report) if report else None,
        ))
    return result


async def source_page(pool: asyncpg.Pool, user: CurrentUser, source: SiteKey, state: str,
                      query: str, page: int) -> SourcePage:
    where = "s.tenant_id=$1 AND s.source=$2 AND ($3='' OR s.state=$3) AND ($4='' OR strpos(lower(s.title),lower($4))>0)"
    total = await pool.fetchval(f"SELECT COUNT(*) FROM library_source_items s WHERE {where}",
                               user.tenant_id, source, state, query)
    rows = await pool.fetch(
        "SELECT s.*,s.snapshot::text AS snapshot,COALESCE(c.state,'') AS catalog_state,COALESCE(c.version,0) AS catalog_version "
        "FROM library_source_items s LEFT JOIN library_catalog c "
        f"ON c.tenant_id=s.tenant_id AND c.resource_id=s.resource_id WHERE {where} "
        "ORDER BY s.course_id,s.position,s.href LIMIT 20 OFFSET $5",
        user.tenant_id, source, state, query, (page - 1) * 20,
    )
    return SourcePage(items=[source_item(row) for row in rows], total=total, page=page)
