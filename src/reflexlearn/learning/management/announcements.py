import asyncpg
from fastapi import HTTPException

from reflexlearn.common.auth import CurrentUser
from .models import AnnouncementAction, AnnouncementInput, AnnouncementPage, ManagedAnnouncement

SELECT = """SELECT a.id AS announcement_id,a.title,a.content,
       CASE WHEN a.withdrawn_at IS NOT NULL THEN 'withdrawn' ELSE a.state END AS state,
       a.published_at,a.updated_at,a.version,
       (SELECT COUNT(*) FROM announcement_reads r WHERE r.announcement_id=a.id AND r.tenant_id=a.tenant_id) AS read_count
       FROM system_announcements a"""


async def list_announcements(
    pool: asyncpg.Pool, user: CurrentUser, page: int, state: str = "",
) -> AnnouncementPage:
    where = ("a.tenant_id=$1 AND ($2::text='' OR "
             "(CASE WHEN a.withdrawn_at IS NOT NULL THEN 'withdrawn' ELSE a.state END)=$2)")
    total = await pool.fetchval("SELECT COUNT(*) FROM system_announcements a WHERE " + where, user.tenant_id, state)
    rows = await pool.fetch(
        SELECT + " WHERE " + where + " ORDER BY a.updated_at DESC,a.id DESC LIMIT 20 OFFSET $3",
        user.tenant_id, state, (page-1)*20,
    )
    return AnnouncementPage(items=[ManagedAnnouncement(**dict(row)) for row in rows], total=total, page=page, page_size=20)


async def save_announcement(
    pool: asyncpg.Pool, user: CurrentUser, body: AnnouncementInput, announcement_id: int | None = None,
) -> ManagedAnnouncement:
    async with pool.acquire() as conn, conn.transaction():
        if announcement_id is None:
            saved_id = await conn.fetchval(
                "INSERT INTO system_announcements(tenant_id,title,content,state) VALUES($1,$2,$3,'draft') RETURNING id",
                user.tenant_id, body.title, body.content,
            )
        else:
            saved_id = await conn.fetchval(
                "UPDATE system_announcements SET title=$3,content=$4,updated_at=NOW(),version=version+1 "
                "WHERE id=$1 AND tenant_id=$2 AND version=$5 AND state='draft' AND withdrawn_at IS NULL RETURNING id",
                announcement_id, user.tenant_id, body.title, body.content, body.expected_version,
            )
            if saved_id is None:
                raise HTTPException(409, "公告已变化或已发布，请重新读取；已发布公告可撤回")
        row = await conn.fetchrow(SELECT + " WHERE a.id=$1 AND a.tenant_id=$2", saved_id, user.tenant_id)
    return ManagedAnnouncement(**dict(row))


async def change_announcement(
    pool: asyncpg.Pool, user: CurrentUser, announcement_id: int, body: AnnouncementAction,
) -> ManagedAnnouncement:
    publish = body.action == "publish"
    async with pool.acquire() as conn, conn.transaction():
        saved_id = await conn.fetchval(
            """UPDATE system_announcements SET state=$3,updated_at=NOW(),version=version+1,
                 published_at=CASE WHEN $4 THEN NOW() ELSE published_at END,
                 withdrawn_at=CASE WHEN $4 THEN NULL ELSE NOW() END
               WHERE id=$1 AND tenant_id=$2 AND version=$5 AND state=$6 AND withdrawn_at IS NULL RETURNING id""",
            announcement_id, user.tenant_id, "published" if publish else "withdrawn", publish,
            body.expected_version, "draft" if publish else "published",
        )
        if saved_id is None:
            raise HTTPException(409, "公告状态已变化，请重新读取后操作")
        row = await conn.fetchrow(SELECT + " WHERE a.id=$1 AND a.tenant_id=$2", saved_id, user.tenant_id)
    return ManagedAnnouncement(**dict(row))
