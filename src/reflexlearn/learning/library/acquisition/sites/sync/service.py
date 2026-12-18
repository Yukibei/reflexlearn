import logging
from datetime import datetime, timezone

import asyncpg
import httpx

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.recommendation.vector.indexing import sync_resource
from ..definitions import SITES, identity, is_article
from ..discovery import discover
from ..http import SiteReader
from ..models import DirectoryLink, DiscoveryResult, SiteKey, SourceItem, SyncRun
from ..parsing import NonArticlePageError, metadata_fingerprint, parse_page
from ..store import load_items, save_item, save_run
from .publishing import existing_catalog, register_page

logger = logging.getLogger(__name__)


async def sync_site(pool: asyncpg.Pool, user: CurrentUser, source: SiteKey,
                    run: SyncRun, publish: bool) -> SyncRun:
    site = SITES[source]
    old_items = await load_items(pool, user.tenant_id, source)
    old_by_key = {identity(site, href): item for href, item in old_items.items()}
    existing = await existing_catalog(pool, user, site)
    async with SiteReader(site) as reader:
        if run.mode == "retry_errors":
            directory = DiscoveryResult(complete=False, notes=["本轮只复核错误记录，不检查完整目录或判定其他章节失效。"], links=[
                DirectoryLink(href=item.snapshot.value.href if item.snapshot else item.href,
                              title=item.title, path=item.path, position=item.position)
                for item in old_items.values() if item.state == "error" and is_article(site, item.href)
            ])
        else:
            directory = await discover(reader)
        run.total = len(directory.links)
        run.notes = directory.notes
        excluded = [href for href, item in old_items.items() if not item.resource_id and not is_article(site, href)]
        if excluded:
            await pool.execute(
                "DELETE FROM library_source_items WHERE tenant_id=$1 AND source=$2 AND href=ANY($3::text[]) AND resource_id=''",
                user.tenant_id, source, excluded,
            )
            run.notes.append(f"已清理 {len(excluded)} 条未关联公共资料的非文章导航记录，不影响教程章节。")
        run.discovery_complete = directory.complete
        run.phase = "正在复核错误记录" if run.mode == "retry_errors" else "正在核对文章与同步目录"
        await save_run(pool, user, run)
        consecutive_failures = 0
        for link in directory.links:
            old = old_by_key.get(identity(site, link.href))
            try:
                response = await reader.fetch(link.href, old.snapshot if old else None)
                if response.status_code == 304 and old and old.snapshot:
                    snapshot = old.snapshot.model_copy(deep=True)
                    snapshot.position = link.position
                    if snapshot.value.href != link.href:
                        snapshot.value.href = link.href
                        snapshot.fingerprint = metadata_fingerprint(snapshot.value)
                    if link.path:
                        snapshot.path = [*link.path, snapshot.value.title][-6:]
                elif response.status_code in {404, 410} or response.url.path.endswith("/404.html"):
                    await record_failure(pool, user, source, link, old, run, "来源页面已不存在", missing=True)
                    continue
                else:
                    response.raise_for_status()
                    snapshot = parse_page(site, link, response)
                item = await register_page(pool, user, site, snapshot, old, existing, run, publish)
                await save_item(pool, user.tenant_id, item, run.run_id)
                if old and old.state == "missing" and item.resource_id:
                    report = await sync_resource(pool, user.tenant_id, item.resource_id)
                    run.indexed += report.indexed
                    run.pending += int(report.status in {"pending", "disabled"})
                consecutive_failures = 0
            except (httpx.HTTPError, ValueError, PermissionError) as cause:
                if isinstance(cause, NonArticlePageError) and not old:
                    run.excluded += 1
                    consecutive_failures = 0
                    logger.info("跳过非教程页 %s：%s", link.href, cause)
                else:
                    await record_failure(pool, user, source, link, old, run, str(cause) or type(cause).__name__)
                    consecutive_failures += 1
                    if consecutive_failures >= 3:
                        run.notes.append("来源连续三页无法核对，已暂停后续请求；未核对条目保留，可待来源恢复后再次同步。")
                        break
            finally:
                run.processed += 1
                if run.processed % 5 == 0 or run.processed == run.total:
                    await save_run(pool, user, run)
                    logger.info("%s 进度 %s/%s，新增%s，变更%s，错误%s",
                                site.name, run.processed, run.total, run.created, run.changed, run.failed)
        if directory.complete and directory.links and run.processed == run.total:
            rows = await pool.fetch(
                "UPDATE library_source_items SET state='missing',note='已移出本轮完整公开目录，暂停新发现；可能为旧入口或跳转别名，可在原站核对' "
                "WHERE tenant_id=$1 AND source=$2 AND last_seen_run IS DISTINCT FROM $3 "
                "AND state<>'missing' RETURNING href,resource_id", user.tenant_id, source, run.run_id,
            )
            run.missing += len(rows)
            for row in rows:
                if row["resource_id"]:
                    report = await sync_resource(pool, user.tenant_id, row["resource_id"])
                    run.pending += int(report.status in {"pending", "disabled"})
    run.state = "partial" if run.failed or run.pending or (run.mode == "full" and not run.discovery_complete) else "completed"
    run.phase = "同步已暂停，待来源恢复后续接" if run.processed < run.total else "错误记录复核结束" if run.mode == "retry_errors" else "目录同步结束"
    run.finished_at = datetime.now(timezone.utc)
    await save_run(pool, user, run)
    return run


async def record_failure(pool: asyncpg.Pool, user: CurrentUser, source: SiteKey, link: DirectoryLink,
                         old: SourceItem | None, run: SyncRun, note: str, *, missing: bool = False) -> None:
    item = old.model_copy(deep=True) if old else SourceItem(source=source, href=link.href, title=link.title, state="error")
    item.state = "missing" if missing or (old and old.state == "missing") else "error"
    item.note = (f"本次核对失败，保留先前失效状态：{note}" if not missing and item.state == "missing" else note)[:1000]
    if missing:
        run.missing += 1
    else:
        run.failed += 1
    await save_item(pool, user.tenant_id, item, run.run_id)
    if item.state == "missing" and item.resource_id:
        report = await sync_resource(pool, user.tenant_id, item.resource_id)
        run.pending += int(report.status in {"pending", "disabled"})
    logger.warning("来源未完成 %s：%s", link.href, note)
