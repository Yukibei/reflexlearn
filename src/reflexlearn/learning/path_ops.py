"""学习路径节点操作：读真实 path_items、标完成、插入补救节点。

/plan 此前展示画像合成的三段示意；本模块让它吃到 PG 真实路径
（learning_goals → learning_paths → path_items），节点操作回写
mastery_status 并重算目标 progress——「标完成」是路径侧的行为回流。
路径数据只存 PG：不可用时读返回空（上层回落合成示意）、写返回
degraded 不假装成功。
"""

from __future__ import annotations

import logging

from reflexlearn.learning.path_models import (
    PathItemView,
    PathOpResult,
    PathOwnershipError,
)
from reflexlearn.learning.goals.reader import list_goal_summaries, read_goal_detail
from reflexlearn.learning.path_models import PathItemResource

logger = logging.getLogger(__name__)

ALLOWED_ITEM_STATUSES = ("not_started", "in_progress", "done")


async def load_active_path_items(*, user_id: str, tenant_id: str, pg_pool) -> list[PathItemView]:
    if pg_pool is None:
        return []
    try:
        goals = await list_goal_summaries(pg_pool, user_id=user_id, tenant_id=tenant_id)
        selected = next((goal for goal in goals.items if goal.is_current), None)
        detail = await read_goal_detail(pg_pool, selected.space_id) if selected else None
        if detail is None:
            return []
        return [PathItemView(
            item_id=step.item_id, sequence=step.sequence, concept=step.concept,
            objective=step.objective, rationale=step.rationale, mastery_status=step.mastery_status,
            resources=[PathItemResource(resource_id=item.resource_id, title=item.title, type=item.type)
                       for item in step.resources],
        ) for step in detail.steps if step.item_id is not None]
    except Exception as exc:
        logger.info("active path items unavailable: %s", exc)
        return []


async def _owned_path_id(conn, item_id: int, *, user_id: str, tenant_id: str) -> int:
    row = await conn.fetchrow(
        """
        SELECT pi.path_id, lg.user_id, lg.tenant_id
        FROM path_items pi
        JOIN learning_paths lp ON lp.id = pi.path_id
        JOIN learning_goals lg ON lg.id = lp.goal_id
        WHERE pi.id=$1
        """,
        item_id,
    )
    if row is None:
        raise LookupError("path_item_not_found")
    if row["user_id"] != user_id or row["tenant_id"] != tenant_id:
        raise PathOwnershipError("path_item_forbidden")
    return int(row["path_id"])


async def _recalc_goal_progress(conn, path_id: int) -> tuple[float, int, int]:
    stats = await conn.fetchrow(
        """
        SELECT COUNT(*) AS total,
               COUNT(*) FILTER (WHERE mastery_status='done') AS done
        FROM path_items WHERE path_id=$1
        """,
        path_id,
    )
    total = int(stats["total"] or 0)
    done = int(stats["done"] or 0)
    progress = round(done / total, 4) if total else 0.0
    await conn.execute(
        """
        UPDATE learning_goals SET progress=$2
        WHERE id = (SELECT goal_id FROM learning_paths WHERE id=$1)
        """,
        path_id,
        progress,
    )
    return progress, done, total


async def update_item_status(
    item_id: int,
    status: str,
    *,
    user_id: str,
    tenant_id: str,
    pg_pool,
    note: str = "",
    resource_ids: list[str] | None = None,
) -> PathOpResult:
    """节点完成与自评反馈、所选资源状态和目标进度原子保存。"""
    from reflexlearn.learning.nodes.completion import record_feedback

    if status not in ALLOWED_ITEM_STATUSES:
        raise ValueError("未知节点状态")
    if pg_pool is None:
        return PathOpResult(ok=False, item_id=item_id, degraded=["pg:unavailable"])
    try:
        async with pg_pool.acquire() as conn:
            path_id = await _owned_path_id(conn, item_id, user_id=user_id, tenant_id=tenant_id)
            async with conn.transaction():
                await conn.execute("SELECT id FROM path_items WHERE path_id=$1 ORDER BY id FOR UPDATE", path_id)
                await record_feedback(conn, item_id, status, note, resource_ids or [])
                await conn.execute(
                    "UPDATE path_items SET mastery_status=$2 WHERE id=$1", item_id, status,
                )
                progress, done, total = await _recalc_goal_progress(conn, path_id)
        return PathOpResult(
            ok=True,
            item_id=item_id,
            mastery_status=status,
            goal_progress=progress,
            done_items=done,
            total_items=total,
        )
    except (LookupError, PathOwnershipError, ValueError):
        raise
    except Exception as exc:
        logger.info("path item status degraded: %s", exc)
        return PathOpResult(ok=False, item_id=item_id, degraded=["pg:write_failed"])


async def insert_remedial_item(
    after_item_id: int,
    *,
    concept: str,
    objective: str,
    rationale: str,
    user_id: str,
    tenant_id: str,
    pg_pool,
) -> PathOpResult:
    """在指定节点后插入补救节点（sequence 后移重排），错题飞轮的路径入口。"""
    if pg_pool is None:
        return PathOpResult(ok=False, degraded=["pg:unavailable"])
    try:
        async with pg_pool.acquire() as conn:
            path_id = await _owned_path_id(
                conn, after_item_id, user_id=user_id, tenant_id=tenant_id
            )
            after_seq = await conn.fetchval(
                "SELECT sequence FROM path_items WHERE id=$1", after_item_id
            )
            base_seq = int(after_seq or 0)
            await conn.execute(
                "UPDATE path_items SET sequence=sequence+1 WHERE path_id=$1 AND sequence>$2",
                path_id,
                base_seq,
            )
            new_id = await conn.fetchval(
                """
                INSERT INTO path_items (
                    path_id, sequence, task_ref, resource_type, concept,
                    objective, rationale, difficulty, mastery_status
                )
                VALUES ($1, $2, $3, 'ai_document', $4, $5, $6, 0.5, 'not_started')
                RETURNING id
                """,
                path_id,
                base_seq + 1,
                f"remedial-{concept or 'mistake'}",
                concept,
                objective,
                rationale,
            )
            progress, done, total = await _recalc_goal_progress(conn, path_id)
        return PathOpResult(
            ok=True,
            item_id=int(new_id),
            mastery_status="not_started",
            goal_progress=progress,
            done_items=done,
            total_items=total,
        )
    except (LookupError, PathOwnershipError):
        raise
    except Exception as exc:
        logger.info("path remedial insert degraded: %s", exc)
        return PathOpResult(ok=False, degraded=["pg:write_failed"])


async def pin_resource_to_item(
    item_id: int,
    resource_id: str,
    *,
    user_id: str,
    tenant_id: str,
    pg_pool,
) -> PathOpResult:
    """把资源显式绑定到路径节点（path_items.resource_id）。节点与资源都须属本
    用户/租户——任一不属拒绝（ACL 命门：绑别人的资源 = 越权读）。资源可置空解绑。"""
    if pg_pool is None:
        return PathOpResult(ok=False, item_id=item_id, degraded=["pg:unavailable"])
    try:
        async with pg_pool.acquire() as conn:
            path_id = await _owned_path_id(conn, item_id, user_id=user_id, tenant_id=tenant_id)
            if resource_id:
                owned = await conn.fetchval(
                    """
                    SELECT 1 FROM resources
                    WHERE id::text=$1 AND user_id=$2 AND tenant_id=$3
                    """,
                    resource_id,
                    user_id,
                    tenant_id,
                )
                if not owned:
                    raise PathOwnershipError("resource_forbidden")
            await conn.execute(
                "UPDATE path_items SET resource_id=$2 WHERE id=$1",
                item_id,
                resource_id or None,
            )
            progress, done, total = await _recalc_goal_progress(conn, path_id)
        return PathOpResult(
            ok=True,
            item_id=item_id,
            goal_progress=progress,
            done_items=done,
            total_items=total,
        )
    except (LookupError, PathOwnershipError):
        raise
    except Exception as exc:
        logger.info("path pin resource degraded: %s", exc)
        return PathOpResult(ok=False, item_id=item_id, degraded=["pg:write_failed"])
