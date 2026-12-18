from datetime import datetime, timezone

import asyncpg
from fastapi import HTTPException

from reflexlearn.common.auth import CurrentUser
from ....models import LibraryEntry
from reflexlearn.learning.recommendation.models import IndexReport
from ....publishing.models import CatalogAction
from ....publishing.mutations import change_catalog_state, save_catalog
from ....publishing.repository import managed_detail
from ..definitions import identity, item_id
from ..models import ApplyResult, PageSnapshot, SiteDefinition, SourceItem, SyncRun
from ..store import save_item


async def existing_catalog(pool: asyncpg.Pool, user: CurrentUser, site: SiteDefinition) -> dict[str, str]:
    rows = await pool.fetch("SELECT resource_id,metadata::text FROM library_catalog WHERE tenant_id=$1", user.tenant_id)
    result: dict[str, str] = {}
    for row in rows:
        item = LibraryEntry.model_validate_json(row["metadata"])
        key = identity(site, item.href)
        if key:
            result.setdefault(key, row["resource_id"])
    return result


async def register_page(
    pool: asyncpg.Pool, user: CurrentUser, site: SiteDefinition, snapshot: PageSnapshot,
    old: SourceItem | None, existing: dict[str, str], run: SyncRun, publish: bool,
) -> SourceItem:
    href = snapshot.value.href
    resource_id = (old.resource_id if old else "") or existing.get(identity(site, href), "")
    applied = old.applied_fingerprint if old else ""
    version = old.applied_version if old else 0
    note = ""
    if resource_id:
        run.unchanged += int(bool(old and applied == snapshot.fingerprint))
        state = "ready" if applied == snapshot.fingerprint else "changed"
        if state == "changed":
            run.changed += 1
            note = "原站元信息待审核，已保留当前资料；不会覆盖人工编辑或自动恢复下架资料。"
        detail = await managed_detail(pool, user, resource_id)
        if detail and old and detail.version != old.applied_version:
            note = "公共资料已被人工维护，本次仅更新来源快照，请审核后处理。"
        if publish and old and applied == snapshot.fingerprint and detail and detail.state == "draft" and version == detail.version:
            detail = await change_catalog_state(pool, user, resource_id, CatalogAction(action="publish", expected_version=detail.version))
            version = detail.version
            record_index(run, detail.index_report)
    else:
        detail = await save_catalog(pool, user, snapshot.value, new_resource_id=item_id(site, href))
        resource_id = detail.resource.resource_id
        applied, version, state = snapshot.fingerprint, detail.version, "ready"
        run.created += 1
        if publish:
            detail = await change_catalog_state(pool, user, resource_id, CatalogAction(action="publish", expected_version=detail.version))
            version = detail.version
            record_index(run, detail.index_report)
        existing[identity(site, href)] = resource_id
    return SourceItem(
        source=site.key, href=old.href if old else href, title=snapshot.value.title, snapshot=snapshot, path=snapshot.path,
        position=snapshot.position, state=state, resource_id=resource_id, applied_fingerprint=applied,
        applied_version=version, note=note, checked_at=datetime.now(timezone.utc),
    )


def record_index(run: SyncRun, report: IndexReport | None) -> None:
    run.published += 1
    if isinstance(report, IndexReport):
        run.indexed += report.indexed
        run.pending += int(report.status in {"pending", "disabled"})


async def apply_snapshot(pool: asyncpg.Pool, user: CurrentUser, site: SiteDefinition, href: str,
                         expected_version: int, publish: bool) -> ApplyResult:
    from ..store import load_items
    item = (await load_items(pool, user.tenant_id, site.key)).get(href)
    if not item or not item.snapshot or item.state == "missing":
        raise HTTPException(404, "没有可采用的来源快照")
    detail = await managed_detail(pool, user, item.resource_id)
    if not detail or detail.version != expected_version:
        raise HTTPException(409, "公共资料已更新，请重新读取后审核")
    if detail.state == "published":
        detail = await change_catalog_state(pool, user, item.resource_id, CatalogAction(action="withdraw", expected_version=detail.version))
    value = item.snapshot.value.model_copy(update={"expected_version": detail.version})
    saved = await save_catalog(pool, user, value, item.resource_id)
    if publish:
        saved = await change_catalog_state(pool, user, item.resource_id, CatalogAction(action="publish", expected_version=saved.version))
    item.applied_version = item.catalog_version = saved.version
    item.applied_fingerprint = item.snapshot.fingerprint
    item.state, item.catalog_state, item.note = "ready", saved.state, ""
    await save_item(pool, user.tenant_id, item, None)
    return ApplyResult(item=item, index_report=saved.index_report)
