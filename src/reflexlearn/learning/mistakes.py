from __future__ import annotations

import time
from collections.abc import Callable
from uuid import uuid4

import asyncpg

from reflexlearn.learning.review.models import (
    AnalysisPatch, MistakeAnalysis, MistakeCreate, MistakeItem, MistakeList, MistakeOrigin,
)


def _row_to_item(row: asyncpg.Record) -> MistakeItem:
    raw = row["analysis"]
    analysis = MistakeAnalysis.model_validate_json(raw) if isinstance(raw, str) else MistakeAnalysis.model_validate(raw or {})
    created = row["created_at"]
    return MistakeItem(
        mistake_id=row["mistake_id"], user_id=row["user_id"], tenant_id=row["tenant_id"],
        question=row["question"], answer=row["answer"], expected=row["expected"] or "",
        concept=row["concept"] or "", source_resource_id=row["source_resource_id"] or "",
        status=row["status"], analysis=analysis, created_at=created.timestamp() if created else 0,
    )


class MistakeStore:
    async def create(
        self, *, body: MistakeCreate, user_id: str, tenant_id: str, pg_pool: asyncpg.Pool,
        origin: MistakeOrigin | None = None,
    ) -> MistakeItem:
        item = MistakeItem(
            mistake_id=uuid4().hex, user_id=user_id, tenant_id=tenant_id,
            question=body.question, answer=body.answer, expected=body.expected, concept=body.concept,
            source_resource_id=body.source_resource_id, created_at=time.time(),
            analysis=MistakeAnalysis(origin=origin or MistakeOrigin()),
        )
        async with pg_pool.acquire(timeout=5) as conn:
            row = await conn.fetchrow(
                "INSERT INTO mistakes(mistake_id,user_id,tenant_id,question,answer,expected,concept,"
                "source_resource_id,status,analysis) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'open',$9::jsonb) RETURNING *",
                item.mistake_id, user_id, tenant_id, item.question, item.answer, item.expected,
                item.concept, item.source_resource_id, item.analysis.model_dump_json(),
            )
        return _row_to_item(row)

    async def get(self, mistake_id: str, *, pg_pool: asyncpg.Pool) -> MistakeItem | None:
        async with pg_pool.acquire(timeout=5) as conn:
            row = await conn.fetchrow("SELECT * FROM mistakes WHERE mistake_id=$1", mistake_id)
        return _row_to_item(row) if row else None

    async def list_for_user(
        self, *, user_id: str, tenant_id: str, pg_pool: asyncpg.Pool, limit: int | None = None,
    ) -> MistakeList:
        async with pg_pool.acquire(timeout=5) as conn:
            rows = await conn.fetch(
                "SELECT * FROM mistakes WHERE user_id=$1 AND tenant_id=$2 "
                "ORDER BY created_at DESC,mistake_id DESC LIMIT $3", user_id, tenant_id, limit,
            )
        return MistakeList(items=[_row_to_item(row) for row in rows])

    async def update(
        self, item: MistakeItem, change: Callable[[MistakeItem], None], *, pg_pool: asyncpg.Pool,
    ) -> MistakeItem:
        async with pg_pool.acquire(timeout=5) as conn:
            async with conn.transaction():
                row = await conn.fetchrow(
                    "SELECT * FROM mistakes WHERE mistake_id=$1 AND user_id=$2 AND tenant_id=$3 FOR UPDATE",
                    item.mistake_id, item.user_id, item.tenant_id,
                )
                if row is None:
                    raise LookupError("错题已不存在，请刷新目录")
                current = _row_to_item(row)
                change(current)
                await conn.execute(
                    "UPDATE mistakes SET analysis=COALESCE(analysis,'{}'::jsonb) || $2::jsonb,status=$3 WHERE mistake_id=$1",
                    current.mistake_id, current.analysis.model_dump_json(), current.status,
                )
        return current

    async def save_analysis(
        self, item: MistakeItem, *, patch: AnalysisPatch, pg_pool: asyncpg.Pool,
    ) -> MistakeItem:
        def apply(current: MistakeItem) -> None:
            if patch.reflection is not None and not (
                current.analysis.reflection and current.analysis.reflection.confirmed
            ):
                current.analysis.reflection = patch.reflection
            if patch.remedial_plan is not None:
                if current.analysis.reflection != item.analysis.reflection:
                    raise ValueError("错因已更新，请根据最新错因重新整理补救计划")
                current.analysis.remedial_plan = patch.remedial_plan
            if patch.targeted_resources is not None:
                current.analysis.targeted_resources = patch.targeted_resources
        return await self.update(item, apply, pg_pool=pg_pool)
