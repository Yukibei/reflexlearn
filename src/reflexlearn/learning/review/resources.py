from __future__ import annotations

from urllib.parse import quote

import asyncpg

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.knowledge.repository import list_documents
from reflexlearn.learning.library.catalog import matching_catalog
from reflexlearn.learning.library.repository import load_library
from .models import MistakeItem, MistakeResource, MistakeResourcePack


async def related_resources(item: MistakeItem, pool: asyncpg.Pool, user: CurrentUser) -> MistakeResourcePack:
    query = item.concept.replace("【演示】", "").strip() or item.question[:80]
    library = await load_library(pool, user)
    catalog = matching_catalog(query, library.catalog)
    owned = [entry for entry in library.items if query.lower() in
             f"{entry.title} {entry.concept} {' '.join(entry.tags)} {entry.summary}".lower()]
    resources: list[MistakeResource] = []
    seen: set[str] = set()
    for entry in [*owned, *catalog]:
        identity = entry.catalog_id or entry.href or entry.resource_id
        if identity in seen:
            continue
        seen.add(identity)
        personal = entry in owned
        resources.append(MistakeResource(
            resource_id=entry.resource_id, mistake_id=item.mistake_id, type=entry.type,
            title=entry.title, summary=entry.summary or entry.content_preview[:180],
            href=f"/resources/{quote(entry.resource_id, safe='')}" if personal else
                 f"/resources/catalog/{quote(entry.resource_id, safe='')}",
            source_label=entry.source_label or entry.provider or ("我的资源" if personal else "资源目录"),
            reason=f"与「{query}」的标题、标签或知识点匹配，请对照具体错因选用。",
        ))
    documents = await list_documents(pool, user)
    for doc in documents.items:
        if query.lower() not in f"{doc.title} {' '.join(doc.tags)} {doc.collection}".lower():
            continue
        resources.append(MistakeResource(
            resource_id=doc.doc_id, mistake_id=item.mistake_id, type="user_upload", title=doc.title,
            href=f"/knowledge?document={quote(doc.doc_id, safe='')}", source_label="我的知识库",
            reason="个人资料的标题、专题或标签与本题知识点匹配。",
            summary="可打开章节、笔记与资料问答。" if doc.section_count else "尚无可读正文，打开后可查看处理状态。",
        ))
    return MistakeResourcePack(
        mistake_id=item.mistake_id, resources=resources[:8], query=query,
        message="按知识点匹配已收录资料和个人资料；未自动判断资料能解决本题。" if resources else
                "暂未匹配到收录资料，可以进入资源页继续搜索课程、文档和视频。",
    )
