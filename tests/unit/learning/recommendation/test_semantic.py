from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from qdrant_client.models import Record, ScoredPoint

from reflexlearn.learning.library.models import LibraryEntry
from reflexlearn.learning.recommendation.models import CatalogDocument
from reflexlearn.learning.recommendation.vector import semantic
from reflexlearn.learning.recommendation.vector.indexing import IndexPayload, fingerprint, point_id


def document(resource_id: str = "one") -> CatalogDocument:
    return CatalogDocument(resource=LibraryEntry(resource_id=resource_id, type="doc", title="Python 函数"), version=2)


def configure(monkeypatch: pytest.MonkeyPatch) -> AsyncMock:
    monkeypatch.setattr(semantic, "get_settings", lambda: SimpleNamespace(
        enable_rag=True, resource_collection="resources", embedding_model="test-model",
        qdrant_timeout_s=1, rag_route_timeout_s=1,
    ))
    client = AsyncMock()
    client.collection_exists.return_value = True
    monkeypatch.setattr(semantic, "get_qdrant", lambda: client)
    return client


@pytest.mark.asyncio
@pytest.mark.parametrize("wrong_field", ["fingerprint", "tenant_id", "embedding_model"])
async def test_stale_foreign_or_wrong_model_vectors_are_not_queried(
    monkeypatch: pytest.MonkeyPatch, wrong_field: str,
) -> None:
    client = configure(monkeypatch)
    item = document()
    payload = IndexPayload(tenant_id="tenant", resource_id="one", fingerprint=fingerprint(item), embedding_model="test-model")
    payload = payload.model_copy(update={wrong_field: "wrong"})
    client.retrieve.return_value = [Record(id=point_id("tenant", "one"), payload=payload.model_dump())]
    encode = AsyncMock()
    monkeypatch.setattr(semantic, "run_model", encode)
    hits, trace = await semantic.semantic_recall([item], "tenant", "Python 函数")
    assert hits == [] and trace.status == "not_indexed"
    encode.assert_not_awaited()
    client.query_points.assert_not_awaited()


@pytest.mark.asyncio
async def test_missing_collection_reports_not_indexed(monkeypatch: pytest.MonkeyPatch) -> None:
    client = configure(monkeypatch)
    client.collection_exists.return_value = False
    hits, trace = await semantic.semantic_recall([document()], "tenant", "Python")
    assert not hits and trace.status == "not_indexed"
    client.retrieve.assert_not_awaited()


@pytest.mark.asyncio
async def test_partial_index_returns_only_current_content(monkeypatch: pytest.MonkeyPatch) -> None:
    client = configure(monkeypatch)
    payload = IndexPayload(tenant_id="tenant", resource_id="one", fingerprint=fingerprint(document()), embedding_model="test-model")
    client.retrieve.return_value = [Record(id=point_id("tenant", "one"), payload=payload.model_dump())]
    client.query_points.return_value = SimpleNamespace(points=[ScoredPoint(
        id=point_id("tenant", "one"), version=1, score=.8, payload=payload.model_dump(),
    )])
    monkeypatch.setattr(semantic, "run_model", AsyncMock(return_value=[.1, .2]))
    hits, trace = await semantic.semantic_recall([document(), document("missing")], "tenant", "Python")
    assert [hit.resource_id for hit in hits] == ["one"]
    assert trace.status == "partial" and trace.count == 1
    filters = client.query_points.call_args.kwargs["query_filter"].model_dump_json()
    assert "tenant" in filters and "test-model" in filters and "one" in filters


@pytest.mark.asyncio
async def test_timeout_does_not_fabricate_semantic_hits(monkeypatch: pytest.MonkeyPatch) -> None:
    client = configure(monkeypatch)
    client.retrieve.side_effect = TimeoutError("offline")
    hits, trace = await semantic.semantic_recall([document()], "tenant", "Python")
    assert not hits and trace.status == "unavailable"
