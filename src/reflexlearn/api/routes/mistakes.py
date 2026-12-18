from __future__ import annotations

import logging
from collections.abc import AsyncIterator

import asyncpg
from fastapi import APIRouter, Depends, HTTPException

from reflexlearn.api.acl import assert_object_access
from reflexlearn.api.deps import get_current_user
from reflexlearn.api.service_deps import safe_pg_pool
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.mistake_flywheel import build_remedial_plan, reflect_mistake
from reflexlearn.learning.mistakes import MistakeStore
from reflexlearn.learning.path_models import PathOwnershipError
from reflexlearn.learning.review.actions import add_attempt, change_status, confirm_cause, insert_step
from reflexlearn.learning.review.models import (
    AnalysisPatch, AttemptCreate, CauseConfirmation, MistakeCreate, MistakeItem, MistakeList,
    PathInsertion, ReviewPatch,
)
from reflexlearn.learning.review.resources import related_resources
from reflexlearn.learning.review.sources import resolve_origin

router = APIRouter()
logger = logging.getLogger(__name__)
_store = MistakeStore()


async def require_pool() -> AsyncIterator[asyncpg.Pool]:
    try:
        pool = await safe_pg_pool()
        if pool is None:
            raise HTTPException(503, "错题暂时无法读取或保存，请稍后重试")
        yield pool
    except PathOwnershipError as cause:
        raise HTTPException(403, "该学习节点不属于当前账户") from cause
    except LookupError as cause:
        raise HTTPException(404, str(cause)) from cause
    except ValueError as cause:
        raise HTTPException(422, str(cause)) from cause
    except (asyncpg.PostgresError, OSError, TimeoutError) as cause:
        logger.exception("mistake storage unavailable")
        raise HTTPException(503, "错题暂时无法读取或保存，请稍后重试") from cause


async def owned_mistake(
    mistake_id: str, user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    item = await _store.get(mistake_id, pg_pool=pool)
    if item is None:
        raise HTTPException(404, "这道错题不存在")
    assert_object_access(user=user, owner_user_id=item.user_id, tenant_id=item.tenant_id, visibility="private")
    return item


@router.post("/mistakes")
async def create_mistake(
    body: MistakeCreate, user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    origin = await resolve_origin(pool, user, body)
    return await _store.create(body=body, user_id=user.user_id, tenant_id=user.tenant_id, pg_pool=pool, origin=origin)


@router.get("/mistakes")
async def list_mistakes(
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeList:
    return await _store.list_for_user(user_id=user.user_id, tenant_id=user.tenant_id, pg_pool=pool)


@router.get("/mistakes/{mistake_id}")
async def get_mistake(item: MistakeItem = Depends(owned_mistake)) -> MistakeItem:
    return item


@router.post("/mistakes/{mistake_id}/reflect")
async def reflect_mistake_route(
    item: MistakeItem = Depends(owned_mistake), pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    return await _store.save_analysis(item, patch=AnalysisPatch(reflection=reflect_mistake(item)), pg_pool=pool)


@router.patch("/mistakes/{mistake_id}/reflection")
async def confirm_mistake_cause(
    value: CauseConfirmation, item: MistakeItem = Depends(owned_mistake),
    pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    return await _store.update(item, lambda current: confirm_cause(current, value), pg_pool=pool)


@router.post("/mistakes/{mistake_id}/plan")
async def plan_mistake_route(
    item: MistakeItem = Depends(owned_mistake), pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    plan = await build_remedial_plan(item)
    return await _store.save_analysis(item, patch=AnalysisPatch(remedial_plan=plan), pg_pool=pool)


@router.post("/mistakes/{mistake_id}/resources")
async def mistake_resources_route(
    item: MistakeItem = Depends(owned_mistake), user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    pack = await related_resources(item, pool, user)
    return await _store.save_analysis(item, patch=AnalysisPatch(targeted_resources=pack), pg_pool=pool)


@router.post("/mistakes/{mistake_id}/attempts")
async def record_attempt(
    value: AttemptCreate, item: MistakeItem = Depends(owned_mistake),
    pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    return await _store.update(item, lambda current: add_attempt(current, value), pg_pool=pool)


@router.patch("/mistakes/{mistake_id}/review")
async def patch_mistake_review(
    value: ReviewPatch, item: MistakeItem = Depends(owned_mistake),
    pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    return await _store.update(item, lambda current: change_status(current, value), pg_pool=pool)


@router.post("/mistakes/{mistake_id}/path")
async def insert_mistake_step(
    value: PathInsertion, item: MistakeItem = Depends(owned_mistake),
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(require_pool),
) -> MistakeItem:
    return await insert_step(pool, user, item, value)
