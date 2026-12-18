from unittest.mock import AsyncMock
from typing import TypedDict

import asyncpg
import pytest
from pydantic import ValidationError

from reflexlearn.learning.nodes.completion import record_feedback
from reflexlearn.learning.nodes.materials import material_metadata
from reflexlearn.learning.nodes.models import MaterialInput, NodeCompletionInput


class ResourceRow(TypedDict):
    resource_id: str


@pytest.mark.parametrize("href", ["javascript:alert(1)", "https://search.bilibili.com/all?keyword=python", "https://example.com/search?q=python"])
def test_search_entries_and_non_web_links_are_not_learning_materials(href: str) -> None:
    with pytest.raises(ValidationError):
        MaterialInput(type="external_video", title="视频", href=href)


def test_external_materials_do_not_require_copying_source_content() -> None:
    value = MaterialInput(type="external_video", title="视频", href="https://www.bilibili.com/video/BV12345678?p=2")
    metadata = material_metadata(value)
    assert metadata.embed_url.endswith("bvid=BV12345678&page=2")
    assert metadata.estimated_minutes is None
    assert metadata.source_label == "用户添加外部资料（未审核）"


def test_unrecognized_sites_get_a_link_without_a_player() -> None:
    value = MaterialInput(type="external_video", title="视频", href="https://example.com/video/123")
    assert material_metadata(value).embed_url == ""


def test_completion_requires_a_learning_record() -> None:
    with pytest.raises(ValidationError):
        NodeCompletionInput(status="done", note="看完了")


async def test_unlinked_material_is_rejected_before_writing_feedback() -> None:
    conn = AsyncMock(spec=asyncpg.Connection)
    conn.fetch.return_value = [ResourceRow(resource_id="11")]
    with pytest.raises(ValueError, match="未关联"):
        await record_feedback(conn, 2, "done", "我已经完成本节练习", ["12"])
    conn.execute.assert_not_awaited()


async def test_feedback_keeps_deduplicated_materials_and_self_report_basis() -> None:
    conn = AsyncMock(spec=asyncpg.Connection)
    conn.fetch.return_value = [ResourceRow(resource_id="11")]
    await record_feedback(conn, 2, "done", "我已经完成本节练习", ["11", "11"])
    args = conn.execute.await_args_list[0].args
    assert '"basis":"self_report"' in args[2]
    assert '"resource_ids":["11"]' in args[2]
    assert conn.execute.await_count == 2
