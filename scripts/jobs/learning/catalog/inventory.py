import asyncio

import asyncpg
from pydantic import BaseModel

from reflexlearn.common.config import get_settings
from reflexlearn.common.logging import configure_logging
from reflexlearn.learning.library.acquisition.sites.models import SourceItem, SyncRun


class CatalogSummary(BaseModel):
    tenant_id: str
    published: int
    videos: int
    external_reading: int
    internal_content: int
    curated: int


class CatalogCount(BaseModel):
    tenant_id: str
    state: str
    kind: str
    topic: str
    language: str
    count: int


class SourceCount(BaseModel):
    tenant_id: str
    source: str
    state: str
    count: int
    published: int


async def main() -> None:
    configure_logging()
    conn = await asyncpg.connect(get_settings().database_url)
    try:
        rows = await conn.fetch(
            "SELECT tenant_id,state,type AS kind,metadata->>'topic_id' AS topic,"
            "COALESCE(metadata->>'language','') AS language,COUNT(*) AS count "
            "FROM library_catalog GROUP BY tenant_id,state,type,topic,language "
            "ORDER BY tenant_id,state,type,topic,language"
        )
        for row in rows:
            count = CatalogCount(
                tenant_id=row["tenant_id"], state=row["state"], kind=row["kind"],
                topic=row["topic"], language=row["language"], count=row["count"],
            )
            print(count.model_dump_json())
        totals = await conn.fetch(
            "SELECT tenant_id,COUNT(*) AS published,"
            "COUNT(*) FILTER (WHERE type='external_video') AS videos,"
            "COUNT(*) FILTER (WHERE type IN ('official_doc','oer','reading','blog')) AS external_reading,"
            "COUNT(*) FILTER (WHERE type IN ('doc','quiz','code')) AS internal_content,"
            "COUNT(*) FILTER (WHERE resource_id LIKE 'catalog-curated-%') AS curated "
            "FROM available_library_catalog WHERE state='published' GROUP BY tenant_id"
        )
        for row in totals:
            summary = CatalogSummary(
                tenant_id=row["tenant_id"], published=row["published"], videos=row["videos"],
                external_reading=row["external_reading"], internal_content=row["internal_content"],
                curated=row["curated"],
            )
            print(summary.model_dump_json())
        counts = await conn.fetch(
            "SELECT s.tenant_id,s.source,s.state,COUNT(*) AS count,"
            "COUNT(*) FILTER (WHERE c.state='published' AND s.state<>'missing') AS published "
            "FROM library_source_items s LEFT JOIN library_catalog c ON c.tenant_id=s.tenant_id AND c.resource_id=s.resource_id "
            "GROUP BY s.tenant_id,s.source,s.state ORDER BY s.tenant_id,s.source,s.state"
        )
        for row in counts:
            print(SourceCount(tenant_id=row["tenant_id"], source=row["source"], state=row["state"], count=row["count"], published=row["published"]).model_dump_json())
        reports = await conn.fetch("SELECT DISTINCT ON (tenant_id,source) report::text FROM library_source_runs ORDER BY tenant_id,source,updated_at DESC")
        for row in reports:
            print(SyncRun.model_validate_json(row["report"]).model_dump_json())
        failures = await conn.fetch("SELECT source,href,title,state,note FROM library_source_items WHERE state IN ('missing','error') ORDER BY source,href LIMIT 30")
        for row in failures:
            print(SourceItem(source=row["source"], href=row["href"], title=row["title"], state=row["state"], note=row["note"]).model_dump_json(exclude_none=True))
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
