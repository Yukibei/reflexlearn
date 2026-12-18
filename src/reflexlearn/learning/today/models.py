from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

ResourceKind = Literal[
    "external_video", "ai_document", "quiz", "official_doc", "oer", "user_upload"
]
PathStatus = Literal["done", "current", "next"]
NodeStatus = Literal["not_started", "in_progress", "done"]


class TodayGoal(BaseModel):
    space_id: str
    title: str


class TodayCurrentNode(BaseModel):
    item_id: int
    title: str
    status: NodeStatus


class TodayOverview(BaseModel):
    state: Literal["no_goal", "no_path", "ready", "completed"] = "no_goal"
    selected_space_id: str = ""
    goals: list[TodayGoal] = Field(default_factory=list)
    selection_changed: bool = False
    path_id: int | None = None
    node_count: int = 0
    done_count: int = 0
    resource_count: int = 0
    review_count: int = 0
    current_node: TodayCurrentNode | None = None
    estimated_minutes: int | None = None
    estimate_source: str = "当前节点暂无带时长的关联资源"


class TodayTask(BaseModel):
    title: str
    reason: str
    estimated_minutes: int | None = None
    space_id: str = ""
    space_name: str = ""
    path_node: str = ""
    primary_action: str = "查看学习目标"


class TodayResource(BaseModel):
    id: str
    type: ResourceKind
    title: str
    provider: str = ""
    source_label: str = ""
    estimated_minutes: int | None = Field(default=None, gt=0)
    reason: str = ""
    href: str
    embed_url: str = ""
    usage_mode: str = "personal"
    source_policy: str = "owned_or_generated"


class TodayPathResource(BaseModel):
    resource_id: str
    title: str
    type: str = ""
    pinned: bool = False


class TodayLearningPathNode(BaseModel):
    id: str
    title: str
    status: PathStatus
    study_status: NodeStatus = "not_started"
    summary: str
    item_id: int
    resources: list[TodayPathResource] = Field(default_factory=list)


class ProfileSignal(BaseModel):
    label: str
    value: str


class TodayProfileSignal(ProfileSignal):
    kind: Literal["preference", "focus"] = "preference"
    scope: Literal["account", "goal"]
    basis: str


class TodayAssessment(BaseModel):
    concept: str
    level: int = Field(ge=0, le=4)
    evidence: str


class TodayGoalProfile(BaseModel):
    formats: list[str] = Field(default_factory=list)
    weekly_minutes: int | None = None
    assessments: list[TodayAssessment] = Field(default_factory=list)


class TodayReviewItem(BaseModel):
    mistake_id: str
    topic: str
    reason: str = "这道错题尚未复盘。"
    due_label: str = "待复盘"


class TodaySummary(BaseModel):
    user_id: str
    greeting: str
    overview: TodayOverview
    current_goal: str = ""
    progress: float = 0.0
    main_task: TodayTask
    path_nodes: list[TodayLearningPathNode] = Field(default_factory=list)
    path_recommendation: str = ""
    resources: list[TodayResource] = Field(default_factory=list)
    tutor_prompt: str = "可以告诉我你的学习目标和目前遇到的问题。"
    quick_actions: list[ProfileSignal] = Field(default_factory=list)
    goal_profile: TodayGoalProfile = Field(default_factory=TodayGoalProfile)
    profile_signals: list[TodayProfileSignal] = Field(default_factory=list)
    review_queue: list[TodayReviewItem] = Field(default_factory=list)
    degraded: list[str] = Field(default_factory=list)


class StoredNode(BaseModel):
    item_id: int
    concept: str
    objective: str
    rationale: str
    mastery_status: NodeStatus
    pinned_resource_id: str
    material_ids: list[str] = Field(default_factory=list)


class StoredResource(BaseModel):
    resource_id: str
    type: str
    title: str
    concept: str
    provider: str
    source_label: str
    estimated_minutes: int | None
    reason: str
    href: str


class TodayData(BaseModel):
    user_id: str
    goals: list[TodayGoal] = Field(default_factory=list)
    selected_space_id: str = ""
    selection_changed: bool = False
    path_id: int | None = None
    nodes: list[StoredNode] = Field(default_factory=list)
    resources: list[StoredResource] = Field(default_factory=list)
    reviews: list[TodayReviewItem] = Field(default_factory=list)
    review_count: int = 0
