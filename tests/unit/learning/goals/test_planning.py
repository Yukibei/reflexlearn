import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from reflexlearn.api.routes.learner import planning
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.dossier.models import Dossier, KnowledgeAxis
from reflexlearn.learning.goals.planning import PathDraft, draft_path
from reflexlearn.learning.spaces import SpaceStore
from reflexlearn.orchestration.schemas import LearningPathPlan, LearningPathStep


def sample_plan() -> LearningPathPlan:
    return LearningPathPlan(steps=[LearningPathStep(
        sequence=1, task_id="one", resource_type="doc", concept="函数", objective="理解返回值",
    )], summary="从返回值开始", strategy="先检查基础")


def frames(blocks: list[str]) -> list[tuple[str, object]]:
    return [(block.splitlines()[0][7:], json.loads(block.splitlines()[1][6:])) for block in blocks]


def setup_stream(monkeypatch, store):
    monkeypatch.setattr(planning, "recommendation_brief", AsyncMock(return_value="未找到相关资源"))
    monkeypatch.setattr(planning, "get_default_trace_store", lambda: SimpleNamespace(record=AsyncMock()))
    monkeypatch.setattr(planning, "get_space_store", lambda: store)
    return planning.path_stream(
        object(), CurrentUser(user_id="learner", tenant_id="tenant"),
        Dossier(goal_id="1", goal="Python函数", version=1), [], "安排路径", "session", object(),
    )


@pytest.mark.asyncio
async def test_stages_include_checkpoints_and_server_assigned_dependencies():
    raw = PathDraft.model_validate({"steps": [
        {"concept": "函数", "objective": "定义函数", "rationale": "从基础开始", "checkpoint": "解释返回值"},
        {"concept": "参数", "objective": "调用函数", "rationale": "建立在函数定义之上", "checkpoint": "独立传参"},
    ], "summary": "函数学习", "strategy": "先学再练"})
    llm = SimpleNamespace(complete=AsyncMock(return_value=SimpleNamespace(text=raw.model_dump_json())))
    dossier = Dossier(goal_id="1", goal="Python", version=1, knowledge=[KnowledgeAxis(concept="函数")])
    plan = await draft_path(llm, dossier, [], "没有目录证据", "安排路径")
    assert "检查点：解释返回值" in plan.steps[0].objective
    assert plan.steps[1].depends_on == [plan.steps[0].task_id]
    assert plan.steps[0].task_id != plan.steps[1].task_id
    assert '"level":null' in llm.complete.call_args.args[0][1]["content"].replace('\\"', '"')


@pytest.mark.asyncio
async def test_success_is_only_emitted_after_persistent_save(monkeypatch):
    store = SimpleNamespace(save_session_outcome=AsyncMock(return_value={"path_saved": True}))
    monkeypatch.setattr(planning, "draft_path", AsyncMock(return_value=sample_plan()))
    events = frames([block async for block in setup_stream(monkeypatch, store)])
    assert events[-1] == ("done", planning.PlanningFrame(status="completed").model_dump())
    assert any(name == "learning_path" for name, _ in events)
    assert store.save_session_outcome.call_args.kwargs["require_persistence"] is True
    assert store.save_session_outcome.call_args.kwargs["outcome"].resources == []


@pytest.mark.asyncio
async def test_save_failure_does_not_claim_path_success(monkeypatch):
    store = SimpleNamespace(save_session_outcome=AsyncMock(side_effect=RuntimeError("db unavailable")))
    monkeypatch.setattr(planning, "draft_path", AsyncMock(return_value=sample_plan()))
    events = frames([block async for block in setup_stream(monkeypatch, store)])
    assert any(name == "error" for name, _ in events)
    assert not any(name == "learning_path" for name, _ in events)
    assert events[-1][1]["status"] == "failed"


@pytest.mark.asyncio
async def test_model_wait_is_bounded_and_cancelled(monkeypatch):
    cancelled = asyncio.Event()

    async def stuck(*args):
        try:
            await asyncio.Event().wait()
        finally:
            cancelled.set()

    store = SimpleNamespace(save_session_outcome=AsyncMock())
    monkeypatch.setattr(planning, "PLANNING_TIMEOUT_S", 0.01)
    monkeypatch.setattr(planning, "draft_path", stuck)
    events = frames([block async for block in setup_stream(monkeypatch, store)])
    assert cancelled.is_set()
    assert events[-1][1]["status"] == "timeout"
    store.save_session_outcome.assert_not_called()


@pytest.mark.asyncio
async def test_strict_persistence_never_uses_memory_when_database_fails(monkeypatch):
    store = SpaceStore()
    monkeypatch.setattr(store, "_save_to_pg", AsyncMock(side_effect=RuntimeError("database write failed")))
    from reflexlearn.learning.space_models import SessionOutcome

    with pytest.raises(RuntimeError, match="database write failed"):
        await store.save_session_outcome(
            space_id="1", user_id="learner", tenant_id="tenant", pg_pool=object(),
            outcome=SessionOutcome(), require_persistence=True,
        )
    assert store._paths == {}
