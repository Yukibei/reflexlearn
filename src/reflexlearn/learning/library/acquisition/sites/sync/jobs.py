import asyncio
import logging
from datetime import datetime, timezone
from uuid import uuid4

import asyncpg
from fastapi import HTTPException

from reflexlearn.common.auth import CurrentUser
from reflexlearn.common.config import get_settings
from reflexlearn.common.db import get_pg_pool
from ....publishing.schema import ensure_schema
from ..models import SiteKey, SyncRun
from ..store import save_run
from .service import sync_site

logger = logging.getLogger(__name__)
TASKS: set[asyncio.Task[SyncRun]] = set()


async def start_sync(pool: asyncpg.Pool, user: CurrentUser, source: SiteKey, *, publish: bool = False, retry_errors: bool = False) -> SyncRun:
    conn = await pool.acquire(timeout=5)
    key = f"catalog-site-sync:{user.tenant_id}:{source}"
    acquired = False
    try:
        acquired = await conn.fetchval("SELECT pg_try_advisory_lock(hashtextextended($1,0))", key)
        if not acquired:
            raise HTTPException(409, "该来源已有同步任务，请查看当前进度")
        await recover_source(pool, user, source)
        run = SyncRun(run_id=uuid4().hex, source=source, mode="retry_errors" if retry_errors else "full",
                      phase="正在读取错误记录" if retry_errors else "正在读取目录", started_at=datetime.now(timezone.utc))
        await save_run(pool, user, run)
    except BaseException:
        if acquired:
            await conn.execute("SELECT pg_advisory_unlock(hashtextextended($1,0))", key)
        await pool.release(conn)
        raise
    task = asyncio.create_task(execute(pool, conn, key, user, run, publish))
    TASKS.add(task)
    task.add_done_callback(TASKS.discard)
    return run


async def execute(pool: asyncpg.Pool, conn: asyncpg.Connection, key: str, user: CurrentUser,
                  run: SyncRun, publish: bool) -> SyncRun:
    try:
        await sync_site(pool, user, run.source, run, publish)
    except asyncio.CancelledError:
        run.state, run.phase = "interrupted", "服务停止，已完成条目保留；可再次同步续接"
        run.finished_at = datetime.now(timezone.utc)
        await save_run(pool, user, run)
        raise
    except Exception as cause:
        logger.exception("来源同步中断 %s", run.source)
        run.state, run.phase = "failed", "同步未完成，可再次同步续接"
        run.notes.append((str(cause) or type(cause).__name__)[:500])
        run.finished_at = datetime.now(timezone.utc)
        await save_run(pool, user, run)
    finally:
        await conn.execute("SELECT pg_advisory_unlock(hashtextextended($1,0))", key)
        await pool.release(conn)
    return run


async def recover_source(pool: asyncpg.Pool, user: CurrentUser, source: SiteKey) -> None:
    rows = await pool.fetch(
        "SELECT report::text FROM library_source_runs WHERE tenant_id=$1 AND source=$2 "
        "AND report->>'state'='running'", user.tenant_id, source,
    )
    for row in rows:
        run = SyncRun.model_validate_json(row["report"])
        run.state, run.phase = "interrupted", "上次任务已中断，重新同步后续接"
        run.finished_at = datetime.now(timezone.utc)
        await save_run(pool, user, run)


async def recover_idle(pool: asyncpg.Pool, user: CurrentUser) -> None:
    from ..definitions import SITES
    async with pool.acquire(timeout=5) as conn:
        for source in SITES:
            key = f"catalog-site-sync:{user.tenant_id}:{source}"
            if await conn.fetchval("SELECT pg_try_advisory_lock(hashtextextended($1,0))", key):
                try:
                    await recover_source(pool, user, source)
                finally:
                    await conn.execute("SELECT pg_advisory_unlock(hashtextextended($1,0))", key)


async def stop_jobs() -> None:
    tasks = list(TASKS)
    for task in tasks:
        task.cancel()
    if tasks:
        await asyncio.gather(*tasks, return_exceptions=True)


async def sync_cli(source: SiteKey, *, publish: bool, retry_errors: bool = False) -> SyncRun:
    settings = get_settings()
    if settings.app_env.lower() != "development":
        raise ValueError("命令行同步仅用于本地开发，正式环境请使用管理端")
    pool = await get_pg_pool()
    try:
        async with pool.acquire(timeout=5) as conn:
            await ensure_schema(conn)
        row = await pool.fetchrow(
            "SELECT id,tenant_id FROM users WHERE id=$1 AND role='admin' AND NOT disabled", settings.admin_username,
        )
        if not row:
            raise ValueError("没有可用的本地管理员，未同步资料")
        user = CurrentUser(user_id=row["id"], tenant_id=row["tenant_id"], role="admin")
        run = await start_sync(pool, user, source, publish=publish, retry_errors=retry_errors)
        tasks = list(TASKS)
        if tasks:
            await asyncio.gather(*tasks)
        print(run.model_dump_json(indent=2), flush=True)
        return run
    finally:
        await stop_jobs()
