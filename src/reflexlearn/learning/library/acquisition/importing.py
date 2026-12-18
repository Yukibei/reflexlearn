import logging

import asyncpg
from fastapi import HTTPException

from reflexlearn.common.auth import CurrentUser
from ..publishing.models import CatalogAction
from ..publishing.mutations import change_catalog_state, save_catalog
from .models import CollectedItem, CollectionFailure, ImportReport, canonical_link


logger = logging.getLogger(__name__)


async def import_collection(
    pool: asyncpg.Pool, user: CurrentUser, items: list[CollectedItem], *, publish: bool = False,
) -> ImportReport:
    if user.role != "admin":
        raise ValueError("收集资料只能由管理员导入公共目录")
    report = ImportReport()
    async with pool.acquire(timeout=5) as lock:
        await lock.execute("SELECT pg_advisory_lock(hashtextextended($1,0))", f"catalog-import:{user.tenant_id}")
        try:
            rows = await lock.fetch(
                "SELECT resource_id,metadata->>'href' AS href FROM library_catalog WHERE tenant_id=$1",
                user.tenant_id,
            )
            ids = {row["resource_id"] for row in rows}
            links = {canonical_link(row["href"]) for row in rows if row["href"]}
            for item in items:
                resource_id = f"catalog-curated-{item.key}"
                href = canonical_link(item.value.href)
                if resource_id in ids or href in links:
                    report.skipped.append(item.key)
                    continue
                try:
                    saved = await save_catalog(pool, user, item.value, new_resource_id=resource_id)
                    report.created.append(resource_id)
                    ids.add(resource_id)
                    links.add(href)
                    if publish:
                        saved = await change_catalog_state(
                            pool, user, resource_id, CatalogAction(action="publish", expected_version=saved.version),
                        )
                        report.published += 1
                        if saved.index_report:
                            report.indexed += saved.index_report.indexed
                            report.pending += int(saved.index_report.status == "pending")
                            report.disabled += int(saved.index_report.status == "disabled")
                    logger.info("已导入 %s，状态 %s", resource_id, saved.state)
                except (asyncpg.PostgresError, HTTPException, ValueError) as cause:
                    report.failures.append(CollectionFailure(
                        key=item.key, source_page=item.source_page, reason=str(cause),
                    ))
                    logger.exception("资料导入未完成 %s", item.key)
        finally:
            await lock.execute("SELECT pg_advisory_unlock(hashtextextended($1,0))", f"catalog-import:{user.tenant_id}")
    return report
