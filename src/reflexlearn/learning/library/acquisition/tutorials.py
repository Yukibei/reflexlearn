import asyncpg

from .sites.models import SiteKey, Tutorial, TutorialChapter, TutorialPage
from .sites.store import source_item


async def tutorial_page(pool: asyncpg.Pool, tenant: str, source: SiteKey | None,
                        course_id: str, query: str, page: int) -> TutorialPage:
    where = ("s.tenant_id=$1 AND ($2::text IS NULL OR s.source=$2) AND s.snapshot IS NOT NULL "
             "AND s.state<>'missing' AND c.state='published'")
    courses = await pool.fetch(
        "SELECT s.course_id,s.source,MIN(s.snapshot->'value'->>'course_title') AS title,COUNT(*) AS chapters "
        "FROM library_source_items s JOIN library_catalog c "
        f"ON c.tenant_id=s.tenant_id AND c.resource_id=s.resource_id WHERE {where} "
        "GROUP BY s.course_id,s.source ORDER BY s.source,title", tenant, source,
    )
    restriction = where + " AND ($3='' OR s.course_id=$3) AND ($4='' OR strpos(lower(s.title),lower($4))>0)"
    total = await pool.fetchval(
        "SELECT COUNT(*) FROM library_source_items s JOIN library_catalog c "
        f"ON c.tenant_id=s.tenant_id AND c.resource_id=s.resource_id WHERE {restriction}",
        tenant, source, course_id, query,
    )
    rows = await pool.fetch(
        "SELECT s.*,s.snapshot::text AS snapshot,c.state AS catalog_state,c.version AS catalog_version "
        "FROM library_source_items s JOIN library_catalog c "
        f"ON c.tenant_id=s.tenant_id AND c.resource_id=s.resource_id WHERE {restriction} "
        "ORDER BY s.course_id,s.position,s.href LIMIT 30 OFFSET $5",
        tenant, source, course_id, query, (page - 1) * 30,
    )
    items = [source_item(row) for row in rows]
    chapters = [TutorialChapter(
        source=item.source, href=item.snapshot.value.href if item.snapshot else item.href,
        title=item.title, path=item.path, position=item.position, resource_id=item.resource_id,
    ) for item in items]
    return TutorialPage(
        courses=[Tutorial(course_id=row["course_id"], source=row["source"], title=row["title"], chapters=row["chapters"]) for row in courses],
        chapters=chapters, total=total, page=page,
    )
