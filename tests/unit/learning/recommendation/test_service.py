from typing import TypedDict, cast
from unittest.mock import AsyncMock

import asyncpg
import pytest

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.library.models import LibraryEntry
from reflexlearn.learning.recommendation import service
from reflexlearn.learning.recommendation.models import CatalogDocument, RecallTrace, RecommendationContext
from reflexlearn.learning.resource_discovery import DiscoverResourceRequest


class VersionRow(TypedDict):
    resource_id: str
    version: int


@pytest.mark.asyncio
@pytest.mark.parametrize("current_version", [None, 2])
async def test_changed_or_withdrawn_catalog_is_removed_before_response(
    monkeypatch: pytest.MonkeyPatch, current_version: int | None,
) -> None:
    document = CatalogDocument(resource=LibraryEntry(
        resource_id="catalog-one", catalog_id="catalog-one", type="doc", title="Python 函数",
    ), version=1)
    monkeypatch.setattr(service, "recommendation_context", AsyncMock(return_value=RecommendationContext(goal="Python 函数")))
    monkeypatch.setattr(service, "catalog_documents", AsyncMock(return_value=[document]))
    monkeypatch.setattr(service, "semantic_recall", AsyncMock(return_value=([], RecallTrace(route="semantic", status="unavailable"))))
    rows = [] if current_version is None else [VersionRow(resource_id="catalog-one", version=current_version)]
    db = AsyncMock(spec=asyncpg.Pool)
    db.fetch.return_value = rows
    result = await service.recommend_resources(cast(asyncpg.Pool, db), CurrentUser(user_id="a", tenant_id="tenant-a"),
        DiscoverResourceRequest(goal="Python 函数", sources=["internal"]), include_online=False)
    assert result.items == []
    assert "semantic:unavailable" in result.degraded
    assert db.fetch.call_args.args[1] == "tenant-a"


@pytest.mark.asyncio
async def test_semantic_failure_preserves_real_keyword_candidates(monkeypatch: pytest.MonkeyPatch) -> None:
    document = CatalogDocument(resource=LibraryEntry(
        resource_id="real-doc", catalog_id="real-doc", type="doc", title="Python 函数",
    ), version=1)
    monkeypatch.setattr(service, "recommendation_context", AsyncMock(return_value=RecommendationContext(goal="Python 函数")))
    monkeypatch.setattr(service, "catalog_documents", AsyncMock(return_value=[document]))
    monkeypatch.setattr(service, "semantic_recall", AsyncMock(return_value=([], RecallTrace(route="semantic", status="unavailable"))))
    db = AsyncMock(spec=asyncpg.Pool)
    db.fetch.return_value = [VersionRow(resource_id="real-doc", version=1)]
    result = await service.recommend_resources(cast(asyncpg.Pool, db), CurrentUser(user_id="a", tenant_id="t"),
        DiscoverResourceRequest(goal="Python 函数", sources=["internal"]), include_online=False)
    assert len(result.items) == 1 and result.items[0].catalog_id == "real-doc"
    assert result.items[0].evidence.routes == ["keyword"]
    assert "semantic:unavailable" in result.degraded


@pytest.mark.asyncio
async def test_no_goal_does_not_search_or_invent_candidates(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service, "recommendation_context", AsyncMock(return_value=RecommendationContext()))
    read_catalog = AsyncMock()
    monkeypatch.setattr(service, "catalog_documents", read_catalog)
    db = AsyncMock(spec=asyncpg.Pool)
    result = await service.recommend_resources(cast(asyncpg.Pool, db), CurrentUser(user_id="a", tenant_id="t"),
                                               DiscoverResourceRequest(use_current_goal=True))
    assert not result.items and "选择学习目标" in result.context_note
    read_catalog.assert_not_awaited()
