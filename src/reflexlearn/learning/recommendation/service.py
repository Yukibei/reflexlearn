import asyncio
import logging

import asyncpg

from reflexlearn.common.auth import CurrentUser
from reflexlearn.common.config import get_settings
from reflexlearn.learning.bilibili_search import get_bili_client
from reflexlearn.learning.library.curriculum.units import UNITS
from reflexlearn.learning.library.models import LibraryEntry
from reflexlearn.learning.mdn_search import get_mdn_client, is_web_topic
from reflexlearn.learning.resource_discovery import (
    DiscoverResourceRequest, ResourceDiscoveryQuery, ResourceDiscoveryResult,
    build_resource_discovery, discovery_query, merge_live_docs, merge_live_videos,
)

from .context import catalog_documents, recommendation_context
from .models import CatalogDocument, RecallHit, RecallTrace, RouteName
from .materials.queries import learning_queries
from .materials.selection import select_materials
from .materials.videos import recall_videos
from .ranking import rank_resources, recommendation_reason
from .recall import keyword_recall, knowledge_recall, query_text
from .vector.semantic import semantic_recall


logger = logging.getLogger(__name__)


async def recommend_resources(
    pool: asyncpg.Pool, user: CurrentUser, request: DiscoverResourceRequest,
    *, include_online: bool = True,
) -> ResourceDiscoveryResult:
    context = await recommendation_context(pool, user, request.goal, request.weak_points,
                                           request.goal_id, request.item_id, request.use_current_goal)
    if not context.goal.strip():
        return ResourceDiscoveryResult(items=[], query=ResourceDiscoveryQuery(goal="", kinds=request.kinds, sources=request.sources),
                                       context_note="先选择学习目标，或输入知识点查找资料。")
    effective = request.model_copy(update={"goal": context.goal, "weak_points": context.weak_points, "limit": 24})
    queries = learning_queries(context.goal, context.concept, context.knowledge_points)
    documents = [item for item in await catalog_documents(pool, user.tenant_id)
                 if (not request.kinds or item.resource.type in request.kinds)
                 and (not request.sources or item.resource.source_key in request.sources)]
    keyword = keyword_recall(documents, context)
    knowledge = knowledge_recall(documents, context, list(UNITS))
    semantic, semantic_trace = await semantic_recall(documents, user.tenant_id, query_text(context))
    routes: dict[RouteName, list[RecallHit]] = {"keyword": keyword, "knowledge": knowledge, "semantic": semantic}
    ranked = rank_resources(documents, context, routes)
    result = build_resource_discovery(effective, ranked, retain_all=True)
    result.traces = [RecallTrace(route=name, status="used" if hits else "empty", count=len(hits))
                     for name, hits in (("keyword", keyword), ("knowledge", knowledge))]
    result.traces.append(semantic_trace)
    if semantic_trace.status in {"unavailable", "not_indexed", "partial", "disabled"}:
        result.degraded.append(f"semantic:{semantic_trace.status}")
    if include_online:
        result = await add_online(result, effective, queries=queries)
    live = [item for item in result.items if item.discovery_source == "live"]
    if live:
        live_documents = [CatalogDocument(resource=LibraryEntry(
            resource_id=item.resource_id, type=item.type, title=item.title, summary=item.content_preview,
            estimated_minutes=item.estimated_minutes, href=item.href, source_kind="external",
            language=item.language, published_at=item.published_at, course_id=item.course_id,
            course_title=item.course_title, chapter_title=item.chapter_title, chapter_count=item.chapter_count,
        ), version=0) for item in live]
        routes["live"] = [RecallHit(resource_id=item.resource_id, score=item.rank_score,
                                   evidence=item.evidence.matched_terms) for item in live]
        all_ranked = rank_resources([*documents, *live_documents], context, routes)
        by_id = {hit.resource.resource_id: hit for hit in all_ranked}
        for item in result.items:
            hit = by_id[item.resource_id]
            item.rank_score, item.evidence = hit.score, hit.evidence
            item.reason = recommendation_reason(hit.evidence)
            if item.chapter_title:
                item.reason += f"；可从课程章节「{item.chapter_title}」开始。"
    versions = {item.resource.resource_id: item.version for item in documents}
    rows = await pool.fetch(
        "SELECT resource_id,version FROM available_library_catalog WHERE tenant_id=$1 AND state='published' "
        "AND resource_id=ANY($2::text[])", user.tenant_id,
        [item.resource_id for item in result.items if item.discovery_source == "catalog"],
    )
    current_versions = {row["resource_id"]: row["version"] for row in rows}
    result.items = [item for item in result.items if item.discovery_source != "catalog"
                    or (item.resource_id in current_versions and current_versions[item.resource_id] == versions[item.resource_id])]
    result.items = select_materials(result.items, request.limit)
    result.query.search_terms = queries
    result.goal_id = str(context.goal_id) if context.goal_id else ""
    result.profile_version = context.dossier.version if context.dossier else 0
    result.context_note = (f"已结合确认画像第 {result.profile_version} 版与资料学习记录排序。"
                           if context.dossier else "尚无已确认画像，按目标与知识关联排序。" if context.goal_id
                           else "按本次检索排序，未使用其他目标的画像。")
    language = context.dossier.preferences.language if context.dossier else None
    label = {"zh": "中文优先", "en": "英文优先", "any": "不限语言"}.get(language or "zh")
    result.context_note += f" 资料语言：{label}{'（默认，可在学习画像修改）' if language is None else ''}。"
    return result


async def add_online(
    result: ResourceDiscoveryResult, request: DiscoverResourceRequest, *, queries: list[str] | None = None,
) -> ResourceDiscoveryResult:
    settings = get_settings()
    video_requested = not request.kinds or "external_video" in request.kinds
    document_requested = not request.kinds or "official_doc" in request.kinds
    queries = queries or learning_queries(discovery_query(request))
    query = queries[0] if queries else ""
    count = 0
    if video_requested and (not request.sources or "bilibili" in request.sources):
        if settings.enable_bilibili_search:
            try:
                recalled = await recall_videos(get_bili_client(), queries)
                result = merge_live_videos(result, recalled.videos, request, retain_all=True, search_terms=queries)
                count += len(recalled.videos)
                if recalled.unavailable:
                    result.degraded.append("bilibili:unavailable")
                if recalled.chapters_unavailable:
                    result.degraded.append("bilibili:chapters_unavailable")
                if not recalled.videos and not recalled.unavailable:
                    result.degraded.append("bilibili:empty")
            except Exception:
                logger.warning("视频资源在线发现不可用", exc_info=True)
                result.degraded.append("bilibili:unavailable")
        else:
            result.degraded.append("bilibili:disabled")
    if (document_requested and (not request.sources or "other" in request.sources)
            and is_web_topic(query) and settings.enable_mdn_search):
        try:
            docs = await asyncio.wait_for(get_mdn_client().search_docs(query, limit=2), 6)
            if docs is None:
                result.degraded.append("mdn:unavailable")
            else:
                result = merge_live_docs(result, docs, request, retain_all=True)
                count += len(docs)
        except Exception:
            logger.warning("文档在线发现不可用", exc_info=True)
            result.degraded.append("mdn:unavailable")
    result.traces.append(RecallTrace(route="live", status="used" if count else "empty", count=count))
    return result
