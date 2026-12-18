from __future__ import annotations

import asyncpg

from reflexlearn.common.auth import CurrentUser

from . import queries
from .models import StoredNode, StoredResource, TodayData, TodayGoal, TodayReviewItem


class GoalUnavailableError(Exception):
    """选择的目标不属于当前账户或已不再活跃。"""


async def load_today_data(pool: asyncpg.Pool, user: CurrentUser) -> TodayData:
    # 同一快照读取目标、路径和统计，避免拼接切换或状态写入前后的数据。
    async with pool.acquire() as conn:
        async with conn.transaction(isolation="repeatable_read", readonly=True):
            goals = [
                TodayGoal(space_id=row["space_id"], title=row["title"])
                for row in await conn.fetch(queries.GOALS, user.user_id, user.tenant_id)
            ]
            saved_id = await conn.fetchval(
                "SELECT today_goal_id::text FROM users WHERE id=$1 AND tenant_id=$2",
                user.user_id, user.tenant_id,
            )
            selected = next((goal for goal in goals if goal.space_id == saved_id), None)
            if selected is None and goals:
                selected = goals[0]
            data = TodayData(
                user_id=user.user_id, goals=goals,
                selected_space_id=selected.space_id if selected else "",
                selection_changed=bool(saved_id and (not selected or saved_id != selected.space_id)),
            )
            data.review_count = await conn.fetchval(
                "SELECT count(*) FROM mistakes WHERE user_id=$1 AND tenant_id=$2 AND status IN ('open','reviewing')",
                user.user_id, user.tenant_id,
            )
            reviews = await conn.fetch(
                """SELECT mistake_id, question, COALESCE(NULLIF(concept, ''), question) AS topic
                   FROM mistakes WHERE user_id=$1 AND tenant_id=$2 AND status IN ('open','reviewing')
                   ORDER BY created_at DESC, mistake_id DESC LIMIT 6""",
                user.user_id, user.tenant_id,
            )
            data.reviews = [
                TodayReviewItem(mistake_id=row["mistake_id"], topic=row["topic"], reason=row["question"])
                for row in reviews
            ]
            if selected:
                await _load_goal_content(conn, data, user)
            return data


async def _load_goal_content(
    conn: asyncpg.Connection, data: TodayData, user: CurrentUser,
) -> None:
    goal_id = int(data.selected_space_id)
    data.path_id = await conn.fetchval(
        """SELECT id FROM learning_paths
           WHERE goal_id=$1 AND user_id=$2 AND tenant_id=$3
           ORDER BY created_at DESC, id DESC LIMIT 1""",
        goal_id, user.user_id, user.tenant_id,
    )
    if data.path_id is not None:
        data.nodes = [
            StoredNode(
                item_id=row["item_id"], concept=row["concept"], objective=row["objective"],
                rationale=row["rationale"], mastery_status=row["mastery_status"],
                pinned_resource_id=row["pinned_resource_id"], material_ids=row["material_ids"],
            )
            for row in await conn.fetch(queries.NODES, data.path_id)
        ]
    data.resources = [
        StoredResource(
            resource_id=row["resource_id"], type=row["type"], title=row["title"],
            concept=row["concept"], provider=row["provider"], source_label=row["source_label"],
            estimated_minutes=row["estimated_minutes"], reason=row["reason"], href=row["href"],
        )
        for row in await conn.fetch(
            queries.RESOURCES, user.user_id, user.tenant_id, goal_id, data.path_id,
        )
    ]


async def select_today_goal(
    pool: asyncpg.Pool, user: CurrentUser, space_id: int,
) -> None:
    async with pool.acquire() as conn, conn.transaction():
        goal_id = await conn.fetchval(
            """SELECT id FROM learning_goals
               WHERE id=$1 AND user_id=$2 AND tenant_id=$3
                 AND COALESCE(status, 'active')='active' FOR SHARE""",
            space_id, user.user_id, user.tenant_id,
        )
        if goal_id is None:
            raise GoalUnavailableError
        saved = await conn.fetchval(
            """UPDATE users SET today_goal_id=$1 WHERE id=$2 AND tenant_id=$3
               RETURNING id""",
            goal_id, user.user_id, user.tenant_id,
        )
        if saved is None:
            raise GoalUnavailableError
