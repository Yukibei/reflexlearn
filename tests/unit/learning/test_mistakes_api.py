from collections.abc import AsyncIterator, Callable
from typing import cast
from unittest.mock import Mock
from uuid import uuid4

import asyncpg
import pytest
from fastapi.testclient import TestClient

import reflexlearn.api.routes.mistakes as route
import reflexlearn.learning.review.resources as matching
from reflexlearn.api.app import create_app
from reflexlearn.common.auth import CurrentUser, issue_token
from reflexlearn.common.config import Settings
from reflexlearn.learning.knowledge.models import DocumentOverview, DocumentRecord
from reflexlearn.learning.library.models import LibraryEntry, LibraryOverview
from reflexlearn.learning.mistakes import MistakeStore
from reflexlearn.learning.review.models import (
    MistakeAnalysis, MistakeCreate, MistakeItem, MistakeList, MistakeOrigin,
)


def _headers(user_id: str, tenant_id: str = "default") -> dict[str, str]:
    token = issue_token(CurrentUser(user_id=user_id, tenant_id=tenant_id, role="student"), Settings())
    return {"Authorization": f"Bearer {token}"}


class ReviewStore(MistakeStore):
    def __init__(self) -> None:
        self.items: dict[str, MistakeItem] = {}

    async def create(
        self, *, body: MistakeCreate, user_id: str, tenant_id: str, pg_pool: asyncpg.Pool,
        origin: MistakeOrigin | None = None,
    ) -> MistakeItem:
        item = MistakeItem(
            mistake_id=uuid4().hex, user_id=user_id, tenant_id=tenant_id,
            question=body.question, answer=body.answer, expected=body.expected, concept=body.concept,
            source_resource_id=body.source_resource_id,
            analysis=MistakeAnalysis(origin=origin or MistakeOrigin()),
        )
        self.items[item.mistake_id] = item.model_copy(deep=True)
        return item

    async def get(self, mistake_id: str, *, pg_pool: asyncpg.Pool) -> MistakeItem | None:
        item = self.items.get(mistake_id)
        return item.model_copy(deep=True) if item else None

    async def list_for_user(
        self, *, user_id: str, tenant_id: str, pg_pool: asyncpg.Pool, limit: int | None = None,
    ) -> MistakeList:
        items = [item.model_copy(deep=True) for item in self.items.values()
                 if item.user_id == user_id and item.tenant_id == tenant_id]
        return MistakeList(items=items if limit is None else items[:limit])

    async def update(
        self, item: MistakeItem, change: Callable[[MistakeItem], None], *, pg_pool: asyncpg.Pool,
    ) -> MistakeItem:
        current = self.items[item.mistake_id].model_copy(deep=True)
        change(current)
        self.items[current.mistake_id] = current.model_copy(deep=True)
        return current


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    async def pool() -> AsyncIterator[asyncpg.Pool]:
        yield cast(asyncpg.Pool, Mock(spec=asyncpg.Pool))

    async def origin(pool: asyncpg.Pool, user: CurrentUser, value: MistakeCreate) -> MistakeOrigin:
        return MistakeOrigin()

    app = create_app()
    app.dependency_overrides[route.require_pool] = pool
    monkeypatch.setattr(route, "_store", ReviewStore())
    monkeypatch.setattr(route, "resolve_origin", origin)
    return TestClient(app)


def _create(client: TestClient) -> str:
    response = client.post("/api/mistakes", headers=_headers("u1"), json={
        "question": "梯度下降为什么没有收敛？", "answer": "沿梯度方向增加参数。",
        "expected": "沿负梯度更新，并核对学习率。", "concept": "梯度下降",
    })
    assert response.status_code == 200
    return response.json()["mistake_id"]


def test_storage_unavailable_never_claims_saved(monkeypatch: pytest.MonkeyPatch) -> None:
    async def unavailable() -> None:
        return None

    monkeypatch.setattr(route, "safe_pg_pool", unavailable)
    client = TestClient(create_app())
    assert client.get("/api/mistakes", headers=_headers("u1")).status_code == 503
    response = client.post("/api/mistakes", headers=_headers("u1"), json={"question": "Q", "answer": "A"})
    assert response.status_code == 503


def test_reference_optional_and_blank_answers_rejected(client: TestClient) -> None:
    response = client.post("/api/mistakes", headers=_headers("u1"), json={"question": " Q ", "answer": " A "})
    assert response.status_code == 200
    assert response.json()["question"] == "Q"
    assert response.json()["expected"] == ""
    assert response.json()["analysis"]["attempts"] == []
    assert client.post("/api/mistakes", headers=_headers("u1"), json={"question": "Q", "answer": "  "}).status_code == 422


def test_acl_applies_to_all_review_actions(client: TestClient) -> None:
    path = f"/api/mistakes/{_create(client)}"
    for method, suffix, body in [
        ("GET", "", None), ("POST", "/reflect", None), ("POST", "/plan", None),
        ("POST", "/resources", None),
        ("PATCH", "/reflection", {"category": "概念不清", "cause": "未理解更新方向"}),
        ("POST", "/attempts", {"answer": "A", "reflection": "R", "outcome": "improved"}),
        ("PATCH", "/review", {"review_status": "reviewed"}),
        ("POST", "/path", {"after_item_id": 1, "step_id": "repair"}),
    ]:
        assert client.request(method, path + suffix, headers=_headers("u2"), json=body).status_code == 403
    assert client.get(path, headers=_headers("u1", "other")).status_code == 403
    assert client.get("/api/mistakes/missing", headers=_headers("u1")).status_code == 404


def test_review_requires_confirmed_cause_and_new_attempt(client: TestClient) -> None:
    path = f"/api/mistakes/{_create(client)}"
    headers = _headers("u1")
    reflected = client.post(path + "/reflect", headers=headers).json()
    assert reflected["status"] == "open"
    assert reflected["analysis"]["reflection"]["category"] == "待确认"
    assert client.post(path + "/plan", headers=headers).status_code == 422
    assert client.patch(path + "/review", headers=headers, json={"review_status": "reviewed"}).status_code == 422
    client.post(path + "/attempts", headers=headers, json={"answer": "负梯度", "reflection": "修正符号", "outcome": "improved"})
    confirmed = client.patch(path + "/reflection", headers=headers, json={"category": "公式/代码错误", "cause": "符号写反"}).json()
    assert confirmed["status"] == "reviewing"
    assert client.patch(path + "/review", headers=headers, json={"review_status": "reviewed"}).status_code == 422
    planned = client.post(path + "/plan", headers=headers).json()
    assert len(planned["analysis"]["remedial_plan"]["steps"]) == 4
    for outcome in ["needs_work", "improved"]:
        client.post(path + "/attempts", headers=headers, json={"answer": "按负梯度更新", "reflection": "核对更新方向", "outcome": outcome})
        completed = client.patch(path + "/review", headers=headers, json={"review_status": "reviewed"})
        assert completed.status_code == (422 if outcome == "needs_work" else 200)
    detail = client.get(path, headers=headers).json()
    assert detail["answer"] == "沿梯度方向增加参数。"
    assert len(detail["analysis"]["attempts"]) == 3
    assert detail["analysis"]["reviewed_at"]
    assert client.post(path + "/reflect", headers=headers).json()["status"] == "reviewed"
    assert client.post(path + "/plan", headers=headers).json()["status"] == "reviewed"
    unchanged = client.patch(path + "/reflection", headers=headers, json={"category": "公式/代码错误", "cause": "符号写反"}).json()
    assert unchanged["status"] == "reviewed"
    changed = client.patch(path + "/reflection", headers=headers, json={"category": "概念不清", "cause": "还未理解方向的含义"}).json()
    assert changed["status"] == "reviewing"
    assert changed["analysis"]["remedial_plan"] is None
    assert changed["analysis"]["reviewed_at"] is None


@pytest.mark.asyncio
async def test_resources_have_real_routes_and_deduplicate_catalog(monkeypatch: pytest.MonkeyPatch) -> None:
    catalog = LibraryEntry(resource_id="gradient-note", catalog_id="gradient-note", type="doc", title="梯度下降知识卡")
    owned = LibraryEntry(resource_id="42", catalog_id="gradient-note", type="doc", title="梯度下降知识卡")

    async def library(pool: asyncpg.Pool, user: CurrentUser) -> LibraryOverview:
        return LibraryOverview(catalog=[catalog], topics=[], units=[], items=[owned])

    async def documents(pool: asyncpg.Pool, user: CurrentUser) -> DocumentOverview:
        return DocumentOverview(items=[DocumentRecord(doc_id="notes", title="梯度下降课堂笔记", section_count=2)])

    monkeypatch.setattr(matching, "load_library", library)
    monkeypatch.setattr(matching, "matching_catalog", lambda query, entries: [catalog])
    monkeypatch.setattr(matching, "list_documents", documents)
    item = MistakeItem(mistake_id="m", user_id="u1", tenant_id="default", question="Q", answer="A", concept="梯度下降")
    pack = await matching.related_resources(item, cast(asyncpg.Pool, Mock(spec=asyncpg.Pool)), CurrentUser(user_id="u1", tenant_id="default", role="student"))
    assert [resource.href for resource in pack.resources] == ["/resources/42", "/knowledge?document=notes"]
    assert all(resource.source_label for resource in pack.resources)
    assert item.status == "open"
