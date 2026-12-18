from typing import Literal

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query

from reflexlearn.api.deps import require_roles
from reflexlearn.api.service_deps import require_pg_pool
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.library.acquisition.sites.definitions import SITES
from reflexlearn.learning.library.acquisition.sites.models import (
    ApplyInput, ApplyResult, SiteKey, SourcePage, SourceStatus, SyncInput, SyncRun,
)
from reflexlearn.learning.library.acquisition.sites.store import source_page, source_statuses
from reflexlearn.learning.library.acquisition.sites.sync.jobs import recover_idle, start_sync
from reflexlearn.learning.library.acquisition.sites.sync.publishing import apply_snapshot
from reflexlearn.security.audit import AuditEvent, AuditLog

router = APIRouter(prefix="/sources", dependencies=[Depends(require_roles("admin"))])


@router.get("")
async def sources(user: CurrentUser = Depends(require_roles("admin")),
                  pool: asyncpg.Pool = Depends(require_pg_pool)) -> list[SourceStatus]:
    await recover_idle(pool, user)
    return await source_statuses(pool, user)


@router.post("/{source}/sync", status_code=202)
async def sync(source: SiteKey, body: SyncInput, user: CurrentUser = Depends(require_roles("admin")),
               pool: asyncpg.Pool = Depends(require_pg_pool)) -> SyncRun:
    run = await start_sync(pool, user, source, publish=body.publish_new, retry_errors=body.retry_errors)
    await AuditLog(pg_pool=pool).record(AuditEvent(
        event_type="admin.source_sync", user_id=user.user_id, tenant_id=user.tenant_id,
        object_type="library_source", object_id=source, status="ok",
        detail={"run_id": run.run_id, "publish_new": body.publish_new, "mode": run.mode},
    ))
    return run


@router.get("/{source}/items")
async def items(source: SiteKey, state: Literal["", "ready", "changed", "missing", "error"] = "",
                q: str = Query(default="", max_length=120), page: int = Query(default=1, ge=1),
                user: CurrentUser = Depends(require_roles("admin")),
                pool: asyncpg.Pool = Depends(require_pg_pool)) -> SourcePage:
    return await source_page(pool, user, source, state, q.strip(), page)


@router.post("/{source}/apply")
async def apply(source: SiteKey, body: ApplyInput, href: str = Query(max_length=2000),
                user: CurrentUser = Depends(require_roles("admin")),
                pool: asyncpg.Pool = Depends(require_pg_pool)) -> ApplyResult:
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction():
            locked = await conn.fetchval(
                "SELECT pg_try_advisory_xact_lock(hashtextextended($1,0))",
                f"catalog-site-sync:{user.tenant_id}:{source}",
            )
            if not locked:
                raise HTTPException(409, "该来源正在同步，请等待结束后审核")
            return await apply_snapshot(pool, user, SITES[source], href, body.expected_version, body.publish_new)
