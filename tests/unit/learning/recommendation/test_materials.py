from typing import cast
from unittest.mock import AsyncMock

import pytest

from reflexlearn.learning.bilibili_search import BiliSearchClient, BiliVideo
from reflexlearn.learning.recommendation.materials.queries import learning_queries
from reflexlearn.learning.recommendation.materials.selection import select_materials
from reflexlearn.learning.recommendation.materials.videos import matching_chapters, recall_videos
from reflexlearn.learning.resource_discovery import (
    DiscoverResourceRequest, ResourceCandidate, ResourceDiscoveryQuery, ResourceDiscoveryResult, ResourceKind, merge_live_videos,
)
from reflexlearn.learning.videos.models import VideoChapter, VideoCourse


def course_fixture() -> VideoCourse:
    return VideoCourse(bvid="BV1At411s7q1", title="Python 从入门到实践完整课程", kind="parts", chapters=[
        VideoChapter(bvid="BV1At411s7q1", page=1, cid=100, title="Python 环境准备"),
        VideoChapter(bvid="BV1At411s7q1", page=2, cid=101, title="条件分支与 if 语句", duration_seconds=650),
        VideoChapter(bvid="BV1At411s7q1", page=3, cid=102, title="循环语句", duration_seconds=720),
    ])


def test_node_uses_knowledge_points_instead_of_presentation_labels() -> None:
    queries = learning_queries("【演示】Python基础巩固（尚未规划路线）", "第一阶段：基础语法起点检查", ["条件分支", "循环"])
    assert queries == ["Python 条件分支", "Python 循环"]
    assert all("演示" not in query and "阶段" not in query for query in queries)


def test_course_title_alone_cannot_claim_a_matched_chapter() -> None:
    course = course_fixture()
    course.title = "Python 条件分支完整课程"
    chapters = matching_chapters(course, ["Python 条件分支"])
    assert [chapter.page for chapter in chapters] == [2]


@pytest.mark.asyncio
async def test_generic_course_can_recommend_its_specific_parts() -> None:
    client = AsyncMock(spec=BiliSearchClient)
    client.search_videos.return_value = [BiliVideo(title="Python 从入门到实践完整课程", bvid="BV1At411s7q1")]
    client.video_course.return_value = course_fixture()
    recalled = await recall_videos(cast(BiliSearchClient, client), ["Python 条件分支"])
    assert len(recalled.videos) == 1
    video = recalled.videos[0]
    assert video.page == 2 and video.cid == 101 and video.chapter_count == 3
    assert video.duration_minutes == 11
    request = DiscoverResourceRequest(goal="Python 条件分支", sources=["bilibili"], kinds=["external_video"])
    result = merge_live_videos(ResourceDiscoveryResult(items=[], query=ResourceDiscoveryQuery(goal=request.goal)),
                               recalled.videos, request)
    assert result.items[0].href.endswith("?p=2")
    assert "page=2&cid=101" in result.items[0].embed_url


@pytest.mark.asyncio
async def test_missing_course_directory_does_not_invent_node_match() -> None:
    client = AsyncMock(spec=BiliSearchClient)
    client.search_videos.return_value = [BiliVideo(title="Python 完整课程", bvid="BV1At411s7q1")]
    client.video_course.return_value = None
    recalled = await recall_videos(cast(BiliSearchClient, client), ["Python 条件分支"])
    assert not recalled.videos and recalled.chapters_unavailable


def test_result_limit_keeps_available_video_reading_and_practice() -> None:
    def candidate(identifier: str, kind: ResourceKind, score: float) -> ResourceCandidate:
        return ResourceCandidate(resource_id=identifier, type=kind, title=identifier,
                                 content_preview="", provider="", source_label="", href="",
                                 estimated_minutes=None, reason="", matched_goal="Python", rank_score=score)
    items = [candidate("reading-1", "doc", .05), candidate("reading-2", "official_doc", .04),
             candidate("reading-3", "doc", .03), candidate("video", "external_video", .016),
             candidate("practice", "quiz", .015)]
    selected = select_materials(items, 3)
    assert {item.resource_id for item in selected} == {"reading-1", "video", "practice"}
