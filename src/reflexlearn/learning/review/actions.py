from __future__ import annotations

import time
from uuid import uuid4

import asyncpg

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.mistakes import _row_to_item
from reflexlearn.learning.path_ops import _owned_path_id, _recalc_goal_progress
from .models import (
    AttemptCreate, CauseConfirmation, MistakeItem, PathInsertion, PathLink, ReviewAttempt, ReviewPatch,
)


def confirm_cause(item: MistakeItem, value: CauseConfirmation) -> None:
    from reflexlearn.learning.mistake_flywheel import reflect_mistake
    if value.category == "待确认":
        raise ValueError("请选择一个已确认的错因")
    current = reflect_mistake(item)
    changed = not current.confirmed or current.category != value.category or current.cause != value.cause
    if not changed:
        return
    current.category = value.category
    current.cause = value.cause
    current.confirmed = True
    current.confirmed_at = time.time()
    current.basis = "learner_confirmed"
    item.analysis.reflection = current
    item.analysis.remedial_plan = None
    item.analysis.reviewed_at = None
    item.status = "reviewing"


def add_attempt(item: MistakeItem, value: AttemptCreate) -> None:
    if len(item.analysis.attempts) >= 100:
        raise ValueError("这道题已保存100次作答，请整理后再录入新的练习")
    item.analysis.attempts.append(ReviewAttempt(
        **value.model_dump(), attempt_id=uuid4().hex, created_at=time.time(),
    ))
    item.analysis.reviewed_at = None
    item.status = "reviewing"


def change_status(item: MistakeItem, value: ReviewPatch) -> None:
    if value.review_status == "reviewed":
        if not item.analysis.reflection or not item.analysis.reflection.confirmed:
            raise ValueError("请先确认错因，再完成复盘")
        if (not item.analysis.attempts or item.analysis.attempts[-1].outcome == "needs_work"
                or item.analysis.attempts[-1].created_at < (item.analysis.reflection.confirmed_at or 0)):
            raise ValueError("请先保存一次重新作答和自评；仍有疑问时继续复盘")
        if item.status != "reviewed":
            item.analysis.reviewed_at = time.time()
    else:
        item.analysis.reviewed_at = None
    item.status = value.review_status


async def insert_step(pool: asyncpg.Pool, user: CurrentUser, item: MistakeItem, value: PathInsertion) -> MistakeItem:
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction():
            row = await conn.fetchrow(
                "SELECT * FROM mistakes WHERE mistake_id=$1 AND user_id=$2 AND tenant_id=$3 FOR UPDATE",
                item.mistake_id, user.user_id, user.tenant_id,
            )
            if row is None:
                raise LookupError("错题不存在")
            current = _row_to_item(row)
            plan = current.analysis.remedial_plan
            step = next((step for step in plan.steps if step.task_id == value.step_id), None) if plan else None
            if step is None:
                raise ValueError("复盘计划已变化，请刷新后重新选择步骤")
            path_id = await _owned_path_id(conn, value.after_item_id, user_id=user.user_id, tenant_id=user.tenant_id)
            await conn.execute("SELECT id FROM path_items WHERE path_id=$1 ORDER BY id FOR UPDATE", path_id)
            goal_id = await conn.fetchval("SELECT goal_id::text FROM learning_paths WHERE id=$1", path_id)
            if any(link.goal_id == goal_id and link.step_id == value.step_id for link in current.analysis.path_links):
                return current
            sequence = await conn.fetchval("SELECT sequence FROM path_items WHERE id=$1", value.after_item_id)
            await conn.execute("UPDATE path_items SET sequence=sequence+1 WHERE path_id=$1 AND sequence>$2", path_id, sequence)
            node_id = await conn.fetchval(
                "INSERT INTO path_items(path_id,sequence,task_ref,resource_type,concept,objective,rationale,difficulty,mastery_status) "
                "VALUES($1,$2,$3,$4,$5,$6,$7,0.5,'not_started') RETURNING id",
                path_id, sequence + 1, f"mistake-{current.mistake_id}-{step.task_id}", step.resource_type,
                current.concept or "错题复盘", step.objective,
                f"{step.rationale}\n\n[返回来源错题](/mistakes?id={current.mistake_id})",
            )
            current.analysis.path_links.append(PathLink(item_id=node_id, goal_id=goal_id,
                                                       step_id=step.task_id, title=step.objective))
            await conn.execute("UPDATE mistakes SET analysis=COALESCE(analysis,'{}'::jsonb) || $2::jsonb WHERE mistake_id=$1",
                               current.mistake_id, current.analysis.model_dump_json())
            await _recalc_goal_progress(conn, path_id)
    return current
