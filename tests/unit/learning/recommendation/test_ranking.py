import pytest

from reflexlearn.learning.dossier.models import Dossier, KnowledgeAxis, LearningPreferences
from reflexlearn.learning.library.models import LibraryEntry
from reflexlearn.learning.recommendation.models import CatalogDocument, LearningSignal, RecallHit, RecommendationContext
from reflexlearn.learning.recommendation.ranking import rank_resources


def document(resource_id: str, kind: str = "doc", level: str = "基础", minutes: int = 20) -> CatalogDocument:
    return CatalogDocument(resource=LibraryEntry(
        resource_id=resource_id, type=kind, title="Python 函数", tags=["Python"],
        level=level, estimated_minutes=minutes,
    ), version=1)


def context(formats: list[str] | None = None) -> RecommendationContext:
    preferences = LearningPreferences(weekly_minutes=60)
    if formats:
        preferences = LearningPreferences.model_validate({"formats": formats, "weekly_minutes": 60})
    return RecommendationContext(goal_id=1, goal="Python 函数", dossier=Dossier(
        goal_id="1", goal="Python 函数", version=3,
        knowledge=[KnowledgeAxis(concept="Python 函数", level=0, evidence="只能解释基本概念")],
        preferences=preferences,
    ))


def test_confirmed_format_can_reorder_nearby_candidates() -> None:
    documents = [document("video", "external_video"), document("text")]
    hits = [RecallHit(resource_id=item.resource.resource_id, score=1) for item in documents]
    ranked = rank_resources(documents, context(["doc"]), {"keyword": hits})
    assert [hit.resource.resource_id for hit in ranked] == ["text", "video"]
    assert ranked[0].evidence.profile_version == 3
    assert "符合已确认的资料形式偏好" in ranked[0].evidence.adjustments


def test_difficulty_and_time_budget_reduce_priority() -> None:
    documents = [document("too-hard", level="深入", minutes=180), document("suitable")]
    hits = [RecallHit(resource_id=item.resource.resource_id, score=1) for item in documents]
    ranked = rank_resources(documents, context(), {"keyword": hits})
    assert ranked[0].resource.resource_id == "suitable"
    assert set(ranked[1].evidence.adjustments) >= {
        "难度高于相关知识自评，顺序后移", "预计用时超出每周预算，建议分次学习",
    }


@pytest.mark.parametrize("state", ["done", "reviewed"])
def test_completed_resource_is_downranked_but_kept(state: str) -> None:
    documents = [document("completed"), document("new")]
    current = context()
    current.signals = [LearningSignal(catalog_id="completed", state=state)]
    ranked = rank_resources(documents, current, {"keyword": [
        RecallHit(resource_id=item.resource.resource_id, score=1) for item in documents
    ]})
    assert [hit.resource.resource_id for hit in ranked] == ["new", "completed"]
    assert "已有完成记录，优先展示其他资料" in ranked[1].evidence.adjustments


def test_missing_self_assessment_does_not_invent_difficulty_reason() -> None:
    current = context()
    assert current.dossier is not None
    current.dossier.knowledge = [KnowledgeAxis(concept="Python")]
    ranked = rank_resources([document("one")], current, {"keyword": [RecallHit(resource_id="one", score=1)]})
    assert all("自评" not in reason for reason in ranked[0].evidence.adjustments)
