from typing import Literal

import asyncpg
from reflexlearn.learning.recommendation.vector.indexing import sync_resource
from reflexlearn.learning.recommendation.models import IndexReport

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import ValidationError

from reflexlearn.api.deps import require_roles
from reflexlearn.api.service_deps import require_pg_pool
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.library.curriculum.units import TOPICS, UNITS
from reflexlearn.learning.library.models import LibraryOverview
from reflexlearn.learning.library.publishing.models import CatalogAction, CatalogInput, CatalogPage, ManagedCatalogDetail
from reflexlearn.learning.library.publishing.mutations import change_catalog_state, save_catalog
from reflexlearn.learning.library.publishing.repository import list_catalog, managed_detail

router = APIRouter(prefix="/resources", dependencies=[Depends(require_roles("admin"))])


@router.get("/options")
async def options() -> LibraryOverview:
    return LibraryOverview(catalog=[], topics=list(TOPICS), units=list(UNITS))


@router.get("")
async def list_resources(
    q: str = Query(default="", max_length=120), state: Literal["", "draft", "published", "withdrawn"] = "",
    page: int = Query(default=1, ge=1, le=100000),
    user: CurrentUser = Depends(require_roles("admin")), pool: asyncpg.Pool = Depends(require_pg_pool),
) -> CatalogPage:
    return await list_catalog(pool, user, q.strip(), state, page)


@router.get("/{resource_id}")
async def detail(resource_id: str, user: CurrentUser = Depends(require_roles("admin")), pool: asyncpg.Pool = Depends(require_pg_pool)) -> ManagedCatalogDetail:
    item = await managed_detail(pool, user, resource_id)
    if item is None:
        raise HTTPException(404, "资料不存在")
    return item


@router.post("", status_code=201)
async def create(body: CatalogInput, user: CurrentUser = Depends(require_roles("admin")), pool: asyncpg.Pool = Depends(require_pg_pool)) -> ManagedCatalogDetail:
    return await save_catalog(pool, user, body)


@router.put("/{resource_id}")
async def edit(resource_id: str, body: CatalogInput, user: CurrentUser = Depends(require_roles("admin")), pool: asyncpg.Pool = Depends(require_pg_pool)) -> ManagedCatalogDetail:
    return await save_catalog(pool, user, body, resource_id)


@router.post("/{resource_id}/state")
async def state(resource_id: str, body: CatalogAction, user: CurrentUser = Depends(require_roles("admin")), pool: asyncpg.Pool = Depends(require_pg_pool)) -> ManagedCatalogDetail:
    try:
        return await change_catalog_state(pool, user, resource_id, body)
    except ValidationError as cause:
        raise HTTPException(422, "发布前请补全分类、来源、简介和正文等信息") from cause


@router.post("/{resource_id}/index", response_model=IndexReport)
async def sync_index(
    resource_id: str, user: CurrentUser = Depends(require_roles("admin")),
    pool: asyncpg.Pool = Depends(require_pg_pool),
) -> IndexReport:
    if await managed_detail(pool, user, resource_id) is None:
        raise HTTPException(404, "资料不存在")
    return await sync_resource(pool, user.tenant_id, resource_id)
