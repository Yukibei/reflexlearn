from __future__ import annotations

import asyncpg

from reflexlearn.common.auth import CurrentUser

from .models import AccountDetails, AccountInfo, Announcement, AnnouncementList


async def read_account(pool: asyncpg.Pool, user: CurrentUser) -> AccountInfo:
    raw = await pool.fetchval(
        "SELECT payload::text FROM account_details WHERE user_id=$1 AND tenant_id=$2",
        user.user_id, user.tenant_id,
    )
    details = AccountDetails.model_validate_json(raw) if raw else AccountDetails()
    return AccountInfo(**details.model_dump(), user_id=user.user_id, role=user.role)


async def save_account(pool: asyncpg.Pool, user: CurrentUser, details: AccountDetails) -> AccountInfo:
    await pool.execute(
        """INSERT INTO account_details(user_id,tenant_id,payload) VALUES($1,$2,$3::jsonb)
           ON CONFLICT(user_id) DO UPDATE SET payload=EXCLUDED.payload, updated_at=NOW()
           WHERE account_details.tenant_id=EXCLUDED.tenant_id""",
        user.user_id, user.tenant_id, details.model_dump_json(),
    )
    return await read_account(pool, user)


async def announcements(pool: asyncpg.Pool, user: CurrentUser) -> AnnouncementList:
    rows = await pool.fetch(
        """SELECT a.id,a.title,a.content,a.published_at,r.read_at FROM system_announcements a
           LEFT JOIN announcement_reads r ON r.announcement_id=a.id AND r.user_id=$1 AND r.tenant_id=$2
           WHERE a.tenant_id=$2 AND a.withdrawn_at IS NULL AND a.state='published' AND a.published_at<=NOW()
           ORDER BY a.published_at DESC,a.id DESC LIMIT 100""",
        user.user_id, user.tenant_id,
    )
    unread = await pool.fetchval(
        """SELECT COUNT(*) FROM system_announcements a
           WHERE a.tenant_id=$2 AND a.withdrawn_at IS NULL AND a.state='published' AND a.published_at<=NOW()
             AND NOT EXISTS(SELECT 1 FROM announcement_reads r
               WHERE r.announcement_id=a.id AND r.user_id=$1 AND r.tenant_id=$2)""",
        user.user_id, user.tenant_id,
    )
    return AnnouncementList(items=[Announcement(
        announcement_id=row["id"], title=row["title"], content=row["content"],
        published_at=row["published_at"], read_at=row["read_at"],
    ) for row in rows], unread=unread)
