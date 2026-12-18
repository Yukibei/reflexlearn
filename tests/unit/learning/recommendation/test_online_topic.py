from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from reflexlearn.learning.bilibili_search import BiliVideo
from reflexlearn.learning.recommendation import service
from reflexlearn.learning.recommendation.recall import matches_online_topic
from reflexlearn.learning.resource_discovery import DiscoverResourceRequest, ResourceDiscoveryQuery, ResourceDiscoveryResult


@pytest.mark.parametrize(("title", "expected"), [
    ("Python 函数参数与返回值", True),
    ("一次函数七大考点", False),
    ("Python 数据分析 Jupyter 入门", False),
    ("JavaScript 函数与闭包", False),
])
def test_python_function_query_requires_language_and_concept(title: str, expected: bool) -> None:
    assert matches_online_topic(title, "Python 函数") is expected


def test_description_can_supply_explicit_topic() -> None:
    assert matches_online_topic("第十讲：函数定义。使用 Python 讲解参数。", "Python 函数")


@pytest.mark.asyncio
async def test_filtered_videos_are_not_merged_and_trace_counts_retained_results(monkeypatch: pytest.MonkeyPatch) -> None:
    client = SimpleNamespace(search_videos=AsyncMock(return_value=[
        BiliVideo(title="一次函数七大考点", bvid="BV-math"),
        BiliVideo(title="Python 函数", bvid="BV-python"),
    ]))
    monkeypatch.setattr(service, "get_bili_client", lambda: client)
    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(enable_bilibili_search=True))
    result = await service.add_online(ResourceDiscoveryResult(items=[], query=ResourceDiscoveryQuery(
        goal="Python 函数", sources=["bilibili"], kinds=["external_video"],
    )), DiscoverResourceRequest(goal="Python 函数", sources=["bilibili"], kinds=["external_video"]))
    assert [item.title for item in result.items] == ["Python 函数"]
    assert result.traces[-1].count == 1


@pytest.mark.asyncio
async def test_all_irrelevant_videos_report_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service, "get_bili_client", lambda: SimpleNamespace(search_videos=AsyncMock(return_value=[
        BiliVideo(title="一次函数压轴题", bvid="BV-math"),
    ])))
    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(enable_bilibili_search=True))
    result = await service.add_online(ResourceDiscoveryResult(items=[], query=ResourceDiscoveryQuery(
        goal="Python 函数", sources=["bilibili"], kinds=["external_video"],
    )), DiscoverResourceRequest(goal="Python 函数", sources=["bilibili"], kinds=["external_video"]))
    assert not result.items and "bilibili:empty" in result.degraded
    assert result.traces[-1].status == "empty" and result.traces[-1].count == 0
