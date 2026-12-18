from datetime import date

import pytest

from reflexlearn.learning.bilibili_search import parse_search_payload
from reflexlearn.learning.dossier.models import Dossier, LearningPreferences
from reflexlearn.learning.library.models import CreateResource, LibraryEntry
from reflexlearn.learning.library.repository import prepare_resource
from reflexlearn.learning.library.sources import SOURCE_NAMES, LanguagePreference, source_for_link
from reflexlearn.learning.recommendation.materials.selection import select_materials
from reflexlearn.learning.recommendation.models import CatalogDocument, RankedResource, RecallHit, RecommendationContext, RecommendationEvidence
from reflexlearn.learning.recommendation.ranking import rank_resources
from reflexlearn.learning.resource_discovery import DiscoverResourceRequest, ResourceCandidate, build_resource_discovery
from reflexlearn.learning.videos.search_models import VideoSearchData, VideoSearchItem, VideoSearchResponse


def candidate(identifier: str, href: str = "", course_id: str = "") -> ResourceCandidate:
    return ResourceCandidate(
        resource_id=identifier, type="external_video", title="Python 函数", href=href,
        course_id=course_id, content_preview="", provider="", source_label="",
        estimated_minutes=None, reason="", matched_goal="Python", rank_score=.02,
    )


@pytest.mark.parametrize("href,expected", [
    ("/resources/catalog/one", "internal"),
    ("https://www.bilibili.com/video/BV1fA4y1o715", "bilibili"),
    ("https://www.icourse163.org/course/BIT-268001", "icourse163"),
    ("https://www.imooc.com/learn/1261", "imooc"),
    ("https://youtu.be/example", "youtube"),
    ("https://bilibili.com.example.org/video/one", "other"),
    ("https://www.xiaolincoding.com/mysql/index/index_interview.html", "xiaolincoding"),
    ("https://liaoxuefeng.com/books/python/function/parameter/index.html", "liaoxuefeng"),
    ("https://javaguide.cn/java/jvm/memory-area.html", "javaguide"),
    ("https://caomaolufei.github.io/AIInfraGuide", "aiinfraguide"),
    ("https://caomaolufei.github.io/AIInfraGuide/inference/", "aiinfraguide"),
    ("https://caomaolufei.github.io/AIInfraGuide-other/", "other"),
    ("https://caomaolufei.github.io/another-guide/", "other"),
    ("https://xiaolincoding.com.example.org/", "other"),
])
def test_platform_comes_from_actual_hostname(href: str, expected: str) -> None:
    assert source_for_link(href) == expected


def test_all_external_sources_fit_discovery_request() -> None:
    sources = [source for source in SOURCE_NAMES if source != "internal"]
    request = DiscoverResourceRequest(goal="Java 基础", sources=sources)
    assert request.sources == sources
    assert len(request.sources) == len(SOURCE_NAMES) - 1


def test_video_kind_does_not_include_other_platforms() -> None:
    ranked = [RankedResource(resource=LibraryEntry(
        resource_id=identifier, type=kind, title="Python 函数", href=href,
    ), score=.02, evidence=RecommendationEvidence()) for identifier, kind, href in [
        ("youtube", "external_video", "https://www.youtube.com/watch?v=one"),
        ("reading", "blog", "https://www.bilibili.com/read/cv123"),
        ("bilibili", "external_video", "https://www.bilibili.com/video/BV1fA4y1o715"),
    ]]
    result = build_resource_discovery(DiscoverResourceRequest(
        goal="Python", kinds=["external_video"], sources=["bilibili"], limit=1,
    ), ranked)
    assert [item.resource_id for item in result.items] == ["bilibili"]


@pytest.mark.parametrize("language,expected", [(None, "zh"), ("zh", "zh"), ("en", "en"), ("any", "en")])
def test_language_preference_ranks_only_recalled_materials(language: LanguagePreference | None, expected: str) -> None:
    documents = [CatalogDocument(resource=LibraryEntry(
        resource_id=code, type="official_doc", title="Python 函数", language=code,
    ), version=1) for code in ("en", "zh")]
    context = RecommendationContext(goal="Python", dossier=Dossier(
        goal_id="1", goal="Python", version=1, preferences=LearningPreferences(language=language),
    ))
    hits = [RecallHit(resource_id=item.resource.resource_id, score=1) for item in documents]
    ranked = rank_resources(documents, context, {"keyword": hits})
    assert ranked[0].resource.resource_id == expected
    if language == "any":
        assert all("语言" not in adjustment for hit in ranked for adjustment in hit.evidence.adjustments)
    if language is None:
        assert "符合默认资料语言规则：中文优先" in ranked[0].evidence.adjustments


def test_unknown_language_is_not_inferred_from_platform() -> None:
    document = CatalogDocument(resource=LibraryEntry(
        resource_id="video", type="external_video", title="Python 函数",
        href="https://www.bilibili.com/video/BV1fA4y1o715",
    ), version=1)
    unrelated = document.model_copy(update={"resource": document.resource.model_copy(update={"resource_id": "unrecalled"})})
    context = RecommendationContext(goal="Python", dossier=Dossier(
        goal_id="1", goal="Python", preferences=LearningPreferences(preferred_sources=["bilibili"]),
    ))
    ranked = rank_resources([document, unrelated], context, {"keyword": [RecallHit(resource_id="video", score=1)]})
    assert [hit.resource.resource_id for hit in ranked] == ["video"]
    assert ranked[0].evidence.adjustments == ["来自偏好平台：B 站"]
    assert document.resource.language == ""


def test_same_course_parts_are_deduplicated_and_limited() -> None:
    root = "https://www.bilibili.com/video/BV1fA4y1o715"
    selected = select_materials([
        candidate("a-root", root), candidate("b-page-one", root + "?p=1"),
        candidate("c-page-two", root + "?p=2"), candidate("d-page-three", root + "?p=3"),
        candidate("e-other", "https://www.bilibili.com/video/BV12A4y1Z7LP"),
    ], 10)
    assert [item.resource_id for item in selected] == ["a-root", "c-page-two", "e-other"]
    assert len(select_materials([candidate(str(index)) for index in range(4)], 10)) == 4


def test_different_video_ids_in_same_course_share_the_cap() -> None:
    items = [candidate(str(index), f"https://example.org/video/{index}", "course-one") for index in range(3)]
    assert len(select_materials(items, 10)) == 2


def test_personal_save_preserves_course_language_and_publication() -> None:
    value = CreateResource(
        type="external_video", title="二分查找", href="https://www.bilibili.com/video/BV1fA4y1o715",
        language="中文", source_published_at=date(2023, 1, 2), course_id="bilibili:BV1fA4y1o715",
        course_title="算法课程", chapter_title="二分查找", chapter_count=12, access_note="按原平台要求登录",
    )
    _, _, metadata = prepare_resource(value)
    assert metadata.course_id == value.course_id and metadata.chapter_title == "二分查找"
    assert metadata.language == "中文" and metadata.published_at == "2023-01-02"
    assert metadata.chapter_count == 12 and metadata.access_note == value.access_note


def test_search_publication_uses_platform_timestamp_and_rejects_incomplete_ids() -> None:
    payload = VideoSearchResponse(code=0, data=VideoSearchData(result=[
        VideoSearchItem(bvid="BV1fA4y1o715", title="Python 函数", pubdate=1672531200),
        VideoSearchItem(bvid="BV12A4y1Z7LP", title="Python 条件", pubdate=999999999999),
        VideoSearchItem(bvid="BV1", title="不完整标识"),
    ]))
    videos = parse_search_payload(payload.model_dump(), 10)
    assert [video.published_at for video in videos] == ["2023-01-01", ""]
