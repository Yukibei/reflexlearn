from __future__ import annotations

from pydantic import BaseModel, Field
from reflexlearn.learning.nodes.models import NodeFeedback
from typing_extensions import NotRequired, TypedDict


class SessionResource(TypedDict):
    type: str
    content: str
    concept: str
    title: str
    task_id: NotRequired[str]
    quality_score: NotRequired[float | None]


class SessionPathStep(TypedDict):
    sequence: int
    task_id: str
    resource_type: str
    concept: NotRequired[str]
    objective: NotRequired[str]
    rationale: NotRequired[str]
    difficulty: NotRequired[float]


class SpacePathResource(BaseModel):
    resource_id: str
    type: str = ""
    title: str = ""
    concept: str = ""
    has_content: bool = False
    provider: str = ""
    source_label: str = ""
    href: str = ""
    embed_url: str = ""
    estimated_minutes: int | None = None
    study_status: str = "unread"


class SpacePathStep(BaseModel):
    item_id: int | None = None
    sequence: int = 0
    task_ref: str = ""
    resource_type: str = ""
    concept: str = ""
    objective: str = ""
    rationale: str = ""
    difficulty: float = 0.0
    mastery_status: str = "not_started"
    resources: list[SpacePathResource] = Field(default_factory=list)
    learning_feedback: NodeFeedback | None = None
    knowledge_points: list[str] = Field(default_factory=list)


class SpaceResource(BaseModel):
    resource_id: str
    type: str
    title: str = ""
    concept: str = ""
    has_content: bool = False
    provider: str = ""
    source_label: str = ""
    href: str = ""
    embed_url: str = ""
    estimated_minutes: int | None = None
    study_status: str = "unread"


class SpaceDetail(BaseModel):
    space_id: str
    user_id: str
    tenant_id: str
    title: str
    course: str = ""
    status: str = "active"
    progress: float = 0.0
    path_summary: str = ""
    path_strategy: str = ""
    steps: list[SpacePathStep] = Field(default_factory=list)
    resources: list[SpaceResource] = Field(default_factory=list)
    resource_count: int = 0
    degraded: list[str] = Field(default_factory=list)


class SpaceSummary(BaseModel):
    space_id: str
    title: str
    status: str
    is_current: bool = False
    node_count: int = 0
    done_count: int = 0
    current_node: str = ""
    concepts: list[str] = Field(default_factory=list)
    resource_count: int = 0


class SpaceList(BaseModel):
    items: list[SpaceSummary] = Field(default_factory=list)
    degraded: list[str] = Field(default_factory=list)


class SessionOutcome(BaseModel):
    resources: list[SessionResource] = Field(default_factory=list)
    path_steps: list[SessionPathStep] = Field(default_factory=list)
    path_summary: str = ""
    path_strategy: str = ""
