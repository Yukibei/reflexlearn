from __future__ import annotations

import hashlib
from typing import Annotated, Literal
from reflexlearn.learning.bilibili_search import BiliVideo
from reflexlearn.learning.mdn_search import MdnDoc
from reflexlearn.learning.library.models import ResourceKind
from reflexlearn.learning.library.sources import SOURCE_NAMES, SourceKey, source_for_link
from reflexlearn.learning.recommendation.models import (
    RankedResource, RecallTrace, RecommendationEvidence,
)
from reflexlearn.learning.recommendation.ranking import recommendation_reason

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, computed_field, field_validator


class DiscoverResourceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    goal: str = Field(default="", max_length=120)
    goal_id: int | None = Field(default=None, ge=1)
    item_id: int | None = Field(default=None, ge=1)
    use_current_goal: bool = False
    weak_points: list[Annotated[str, StringConstraints(max_length=240)]] = Field(default_factory=list, max_length=8)
    kinds: list[ResourceKind] = Field(default_factory=list, max_length=8)
    sources: list[SourceKey] = Field(default_factory=list, max_length=len(SOURCE_NAMES))
    limit: int = Field(default=9, ge=1, le=24)

    @field_validator("weak_points")
    @classmethod
    def trim_weak_points(cls, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value if item.strip()]
        return cleaned[:8]


class ResourceDiscoveryQuery(BaseModel):
    search_terms: list[str] = Field(default_factory=list)
    goal: str
    weak_points: list[str] = Field(default_factory=list)
    kinds: list[ResourceKind] = Field(default_factory=list)
    sources: list[SourceKey] = Field(default_factory=list)


class ResourceCandidate(BaseModel):
    catalog_id: str = ""
    discovery_source: Literal["catalog", "live"] = "live"
    author: str = ""
    course_title: str = ""
    chapter_title: str = ""
    chapter_count: int = 0
    course_id: str = ""
    language: str = ""
    published_at: str = ""
    access_note: str = ""
    resource_id: str
    type: ResourceKind
    title: str
    content_preview: str
    provider: str
    source_label: str
    href: str
    embed_url: str = ""
    usage_mode: str = "metadata_only"
    source_policy: str = "embed_or_redirect_only"
    estimated_minutes: int | None
    reason: str
    matched_goal: str
    matched_weak_points: list[str] = Field(default_factory=list)
    rank_score: float
    evidence: RecommendationEvidence = Field(default_factory=RecommendationEvidence)

    @computed_field
    @property
    def source_key(self) -> SourceKey:
        return source_for_link(self.href)


class ResourceDiscoveryResult(BaseModel):
    items: list[ResourceCandidate]
    query: ResourceDiscoveryQuery
    degraded: list[str] = Field(default_factory=list)
    traces: list[RecallTrace] = Field(default_factory=list)
    goal_id: str = ""
    profile_version: int = 0
    context_note: str = ""


def build_resource_discovery(
    req: DiscoverResourceRequest, ranked: list[RankedResource],
    *, retain_all: bool = False,
) -> ResourceDiscoveryResult:
    candidates: list[ResourceCandidate] = []
    for hit in ranked:
        item = hit.resource
        if (req.kinds and item.type not in req.kinds) or (req.sources and item.source_key not in req.sources):
            continue
        candidates.append(ResourceCandidate(
            catalog_id=item.catalog_id, discovery_source="catalog", resource_id=item.resource_id,
            type=item.type, title=item.title, author=item.author, content_preview=item.summary,
            provider=item.provider, source_label=item.source_label,
            href=item.href or f"/resources/catalog/{item.resource_id}", embed_url=item.embed_url,
            usage_mode=item.usage_mode, source_policy=item.source_policy,
            language=item.language, published_at=item.published_at, access_note=item.access_note,
            course_id=item.course_id, course_title=item.course_title,
            chapter_title=item.chapter_title, chapter_count=item.chapter_count,
            estimated_minutes=item.estimated_minutes, reason=recommendation_reason(hit.evidence),
            matched_goal=req.goal, matched_weak_points=[
                point for point in req.weak_points if point.casefold() in
                (item.title + " " + item.summary + " " + " ".join(item.tags)).casefold()
            ], rank_score=hit.score, evidence=hit.evidence,
        ))
    return ResourceDiscoveryResult(
        items=candidates if retain_all else candidates[:req.limit], query=ResourceDiscoveryQuery(
            goal=req.goal, weak_points=req.weak_points, kinds=req.kinds, sources=req.sources,
        ),
    )


def _topic(goal: str, weak_points: list[str]) -> str:
    return weak_points[0] if weak_points else goal


def discovery_topic(req: DiscoverResourceRequest) -> str:
    """在线发现优先围绕当前节点的薄弱点选题。"""
    return _topic(req.goal, req.weak_points[:4])


def discovery_query(req: DiscoverResourceRequest) -> str:
    """真实搜索关键词：goal + 选题组合，避免单独薄弱点（如「数学推导」）太泛跑题。"""
    topic = discovery_topic(req)
    if topic and topic != req.goal:
        return f"{req.goal} {topic}"
    return req.goal


def merge_live_videos(
    result: ResourceDiscoveryResult,
    videos: list[BiliVideo],
    req: DiscoverResourceRequest,
    *, retain_all: bool = False, search_terms: list[str] | None = None,
) -> ResourceDiscoveryResult:
    """合并具体视频与精选目录，视频搜索不产生平台入口或虚构教程。"""
    if not videos:
        return result
    topic = discovery_topic(req)
    weak_points = req.weak_points[:4]
    existing = {item.href for item in result.items}
    kept = result.items
    live: list[ResourceCandidate] = []
    for index, video in enumerate(videos):
        href = f"https://www.bilibili.com/video/{video.bvid}"
        if video.chapter_title or video.page > 1:
            href += f"?p={video.page}"
        if href in existing:
            continue
        existing.add(href)
        embed_url = f"https://player.bilibili.com/player.html?bvid={video.bvid}&page={video.page}"
        if video.cid:
            embed_url += f"&cid={video.cid}"
        author = f"UP 主 {video.author} · " if video.author else ""
        live.append(
            ResourceCandidate(
                resource_id=f"candidate-bilibili-{video.bvid}-p{video.page}",
                course_id=video.course_id, published_at=video.published_at,
                course_title=video.course_title, chapter_title=video.chapter_title, chapter_count=video.chapter_count,
                type="external_video",
                title=video.title,
                author=video.author,
                content_preview=(video.description or f"{author}来自 B 站的真实搜索结果。")[:160],
                provider="Bilibili",
                source_label="B 站视频",
                href=href, embed_url=embed_url,
                estimated_minutes=video.duration_minutes,
                reason=(f"课程目录中与本节相关的章节：{video.chapter_title}。可先观看，再结合阅读与练习核对理解。"
                        if video.chapter_title else f"{author}围绕「{topic}」的视频候选，建议结合阅读与练习学习。"),
                matched_goal=req.goal,
                matched_weak_points=weak_points,
                rank_score=1 / (61 + index),
                evidence=RecommendationEvidence(routes=["live"], matched_terms=[
                    f"视频来源检索：{query}" for query in (search_terms or [discovery_query(req)])
                ] + ([f"课程章节：{video.chapter_title}"] if video.chapter_title else [])),
            )
        )
    ranked = sorted([*live, *kept], key=lambda item: item.rank_score, reverse=True)
    return ResourceDiscoveryResult(
        **result.model_dump(exclude={"items"}), items=ranked if retain_all else ranked[:req.limit],
    )


def merge_live_docs(
    result: ResourceDiscoveryResult,
    docs: list[MdnDoc],
    req: DiscoverResourceRequest,
    *, retain_all: bool = False,
) -> ResourceDiscoveryResult:
    """合并具体MDN文档与精选目录，按来源链接去重。"""
    if not docs:
        return result
    topic = discovery_topic(req)
    weak_points = req.weak_points[:4]
    existing = {item.href for item in result.items}
    kept = result.items
    live: list[ResourceCandidate] = []
    for index, doc in enumerate(docs):
        if doc.url in existing:
            continue
        existing.add(doc.url)
        # 完整来源链接参与标识，避免不同文档的相同尾段导致保存冲突。
        doc_hash = hashlib.sha1(doc.url.encode("utf-8")).hexdigest()[:12]
        live.append(
            ResourceCandidate(
                resource_id=f"candidate-mdn-{doc_hash}",
                type="official_doc",
                title=doc.title,
                content_preview=(doc.summary or "MDN Web 官方文档")[:160],
                provider="MDN",
                source_label="官方文档",
                href=doc.url,
                estimated_minutes=None,
                reason=f"MDN 关于「{topic}」的权威文档，用来校准概念边界和标准用法。",
                matched_goal=req.goal,
                matched_weak_points=weak_points,
                rank_score=1 / (61 + index),
                evidence=RecommendationEvidence(routes=["live"], matched_terms=[f"文档来源检索：{discovery_query(req)}"]),
            )
        )
    ranked = sorted([*live, *kept], key=lambda item: item.rank_score, reverse=True)
    return ResourceDiscoveryResult(
        **result.model_dump(exclude={"items"}), items=ranked if retain_all else ranked[:req.limit],
    )
