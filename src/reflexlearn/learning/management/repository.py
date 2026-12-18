from datetime import timedelta

import asyncpg

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.library.publishing.repository import list_catalog
from .models import DailyCount, ManagementOverview, ManagedUser, UserPage


async def overview(pool: asyncpg.Pool, user: CurrentUser) -> ManagementOverview:
    row = await pool.fetchrow(
        """SELECT
          (SELECT COUNT(*) FROM users WHERE tenant_id=$1 AND role<>'admin') AS learner_count,
          (SELECT COUNT(*) FROM users WHERE tenant_id=$1 AND disabled) AS disabled_count,
          (SELECT COUNT(*) FROM learning_goals WHERE tenant_id=$1) AS goal_count,
          (SELECT COUNT(*) FROM resources WHERE tenant_id=$1) AS resource_count,
          (SELECT COUNT(*) FROM path_items pi JOIN learning_paths p ON p.id=pi.path_id
            WHERE p.tenant_id=$1 AND pi.mastery_status='done'
              AND p.id=(SELECT id FROM learning_paths latest
                        WHERE latest.goal_id=p.goal_id AND latest.user_id=p.user_id
                          AND latest.tenant_id=p.tenant_id
                        ORDER BY latest.created_at DESC,latest.id DESC LIMIT 1)) AS completed_nodes,
          (SELECT COUNT(*) FROM system_announcements WHERE tenant_id=$1
             AND state='published' AND withdrawn_at IS NULL AND published_at<=NOW()) AS published_announcements,
          (SELECT COUNT(DISTINCT (user_id,goal_id)) FROM learner_dossier_versions WHERE tenant_id=$1) AS profile_count""",
        user.tenant_id,
    )
    kinds = await pool.fetch("SELECT type,COUNT(*) AS n FROM resources WHERE tenant_id=$1 GROUP BY type", user.tenant_id)
    days = await pool.fetch(
        "SELECT (created_at AT TIME ZONE 'Asia/Shanghai')::date AS day,COUNT(*) AS n "
        "FROM users WHERE tenant_id=$1 AND role<>'admin' GROUP BY day", user.tenant_id,
    )
    end = await pool.fetchval("SELECT (NOW() AT TIME ZONE 'Asia/Shanghai')::date")
    counts = {item["day"]: item["n"] for item in days}
    catalog = await list_catalog(pool, user, "", "draft", 1)
    return ManagementOverview(
        **dict(row), catalog_counts=catalog.counts, pending_resources=catalog.items[:3], resources_by_type={item["type"] or "other": item["n"] for item in kinds},
        registrations=[DailyCount(day=end-timedelta(days=offset), count=counts.get(end-timedelta(days=offset), 0)) for offset in reversed(range(14))],
    )


async def users(
    pool: asyncpg.Pool, user: CurrentUser, query: str, page: int, role: str = "", status: str = "",
) -> UserPage:
    pattern = "%" + query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    where = ("u.tenant_id=$1 AND (u.id ILIKE $2 OR COALESCE(a.payload->>'display_name','') ILIKE $2) "
             "AND ($3::text='' OR u.role=$3) "
             "AND ($4::text='' OR u.disabled=($4='disabled'))")
    total = await pool.fetchval(f"SELECT COUNT(*) FROM users u LEFT JOIN account_details a ON a.user_id=u.id AND a.tenant_id=u.tenant_id WHERE {where}", user.tenant_id, pattern, role, status)
    rows = await pool.fetch(
        f"""SELECT u.id AS user_id,COALESCE(a.payload->>'display_name','') AS display_name,
                   u.role,u.disabled,u.created_at,u.last_login_at,
                   (SELECT COUNT(*) FROM learning_goals g WHERE g.user_id=u.id AND g.tenant_id=u.tenant_id) AS goal_count,
                   (SELECT COUNT(*) FROM resources r WHERE r.user_id=u.id AND r.tenant_id=u.tenant_id) AS resource_count
            FROM users u LEFT JOIN account_details a ON a.user_id=u.id AND a.tenant_id=u.tenant_id
            WHERE {where} ORDER BY u.created_at DESC,u.id LIMIT 20 OFFSET $5""",
        user.tenant_id, pattern, role, status, (page-1)*20,
    )
    return UserPage(items=[ManagedUser(**dict(row)) for row in rows], total=total, page=page, page_size=20)
