from __future__ import annotations

import asyncio
import logging

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query

from reflexlearn.common.config import get_settings
from reflexlearn.learning.bilibili_search import get_bili_client
from reflexlearn.learning.videos.models import VideoCourse

from reflexlearn.api.deps import get_current_user
from reflexlearn.api.service_deps import safe_pg_pool
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.library.publishing.repository import published_catalog, published_detail, published_units
from reflexlearn.learning.library.models import (
    CreateResource, CatalogDetail, LibraryOverview, ResourceNote, ResourceNoteResult, ResourceSaved,
    UnitDetail, LessonContent,
)
from reflexlearn.learning.library.repository import create_resource, load_library, save_note, saved_resource_id

router = APIRouter(prefix="/library")
logger = logging.getLogger(__name__)


async def require_pool() -> asyncpg.Pool:
    pool = await safe_pg_pool()
    if pool is None:
        raise HTTPException(503, "学习记录暂时无法连接，请稍后重试")
    return pool


@router.get("")
async def overview(user: CurrentUser = Depends(get_current_user)) -> LibraryOverview:
    try:
        return await load_library(await safe_pg_pool(), user)
    except (asyncpg.PostgresError, OSError, TimeoutError):
        logger.exception("resource library unavailable")
        return await load_library(None, user)


@router.get("/video-course")
async def video_course(
    bvid: str = Query(pattern=r"^BV[0-9A-Za-z]{10}$"),
    user: CurrentUser = Depends(get_current_user),
) -> VideoCourse:
    if not get_settings().enable_bilibili_search:
        raise HTTPException(503, "在线视频来源暂未启用，可前往原平台学习")
    try:
        course = await asyncio.wait_for(get_bili_client().video_course(bvid), 8)
    except TimeoutError:
        course = None
    if course is None:
        raise HTTPException(503, "暂时无法读取课程目录，可先播放或前往原平台学习")
    return course


@router.get("/catalog/{resource_id}")
async def catalog_detail(resource_id: str, user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(require_pool)) -> CatalogDetail:
    result = await published_detail(pool, user.tenant_id, resource_id)
    if result is None:
        raise HTTPException(404, "收录资料不存在或已下架")
    item, content = result
    item.saved_resource_id = await saved_resource_id(pool, user, item)
    units = await published_units(pool, user.tenant_id)
    return CatalogDetail(resource=item, units=[unit for unit in units if resource_id in unit.resource_ids], content=content)

@router.get("/units/{unit_id}")
async def unit_detail(unit_id: str, user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(require_pool)) -> UnitDetail:
    units = await published_units(pool, user.tenant_id)
    unit = next((item for item in units if item.unit_id == unit_id), None)
    if unit is None:
        raise HTTPException(404, "学习单元不存在")
    catalog = await published_catalog(pool, user.tenant_id)
    resources = [item for item in catalog if item.resource_id in unit.resource_ids]
    lessons: list[LessonContent] = []
    for item in resources:
        detail = await published_detail(pool, user.tenant_id, item.resource_id)
        if detail and detail[1]:
            lessons.append(LessonContent(resource_id=item.resource_id, content=detail[1]))
    return UnitDetail(unit=unit, prerequisites=[item for item in units if item.unit_id in unit.prerequisites], resources=resources, lessons=lessons)

@router.post("/resources")
async def save(
    value: CreateResource, user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(require_pool),
) -> ResourceSaved:
    try:
        return await create_resource(pool, user, value)
    except ValueError as cause:
        raise HTTPException(422, str(cause)) from cause
    except (asyncpg.PostgresError, OSError, TimeoutError) as cause:
        logger.exception("resource save failed")
        raise HTTPException(503, "资料尚未保存，请重试") from cause


@router.put("/resources/{resource_id}/note")
async def note(
    resource_id: str, value: ResourceNote, user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(require_pool),
) -> ResourceNoteResult:
    if not await save_note(pool, user, resource_id, value.note):
        raise HTTPException(404, "资料不存在或不属于当前账户")
    return ResourceNoteResult()
