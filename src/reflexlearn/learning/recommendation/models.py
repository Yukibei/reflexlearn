from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from reflexlearn.learning.dossier.models import Dossier
from reflexlearn.learning.library.models import LibraryEntry


RouteName = Literal["keyword", "semantic", "knowledge", "live"]


class RecommendationModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CatalogDocument(RecommendationModel):
    resource: LibraryEntry
    version: int
    content: str = ""
    unit_ids: list[str] = Field(default_factory=list)


class LearningSignal(RecommendationModel):
    catalog_id: str
    href: str = ""
    state: str


class RecommendationContext(RecommendationModel):
    goal_id: int | None = None
    goal: str = ""
    concept: str = ""
    knowledge_points: list[str] = Field(default_factory=list)
    weak_points: list[str] = Field(default_factory=list)
    dossier: Dossier | None = None
    signals: list[LearningSignal] = Field(default_factory=list)
    confirmed_difficulties: list[str] = Field(default_factory=list)


class RecallHit(RecommendationModel):
    resource_id: str
    score: float
    evidence: list[str] = Field(default_factory=list)


class RecallTrace(RecommendationModel):
    route: RouteName
    status: Literal["used", "empty", "unavailable", "not_indexed", "partial", "disabled"]
    count: int = 0


class RecommendationEvidence(RecommendationModel):
    routes: list[RouteName] = Field(default_factory=list)
    matched_terms: list[str] = Field(default_factory=list)
    adjustments: list[str] = Field(default_factory=list)
    profile_version: int = 0
    rrf_score: float = 0


class RankedResource(RecommendationModel):
    resource: LibraryEntry
    score: float
    evidence: RecommendationEvidence


class IndexReport(RecommendationModel):
    status: Literal["ready", "removed", "pending", "disabled"]
    indexed: int = 0
    message: str = ""
