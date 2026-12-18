from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MistakeStatus = Literal["open", "reviewing", "reviewed"]
MistakeCategory = Literal["待确认", "概念不清", "步骤遗漏", "公式/代码错误", "审题偏差", "记忆遗忘", "其他原因"]
ReviewOutcome = Literal["needs_work", "improved", "confident"]


class MistakeOrigin(BaseModel):
    resource_title: str = ""
    catalog_id: str = ""
    item_id: int | None = None
    goal_id: str = ""
    node_title: str = ""


class MistakeCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=12000)
    answer: str = Field(min_length=1, max_length=12000)
    expected: str = Field(default="", max_length=12000)
    concept: str = Field(default="", max_length=120)
    source_resource_id: str = Field(default="", max_length=160)
    source_catalog_id: str = Field(default="", max_length=160)
    source_item_id: int | None = Field(default=None, gt=0)


class MistakeReflection(BaseModel):
    mistake_id: str
    category: MistakeCategory = "待确认"
    cause: str
    evidence: list[str] = Field(default_factory=list)
    remedial_goal: str = ""
    difficulty: float = 0.5
    confirmed: bool = False
    confirmed_at: float | None = None
    basis: Literal["review_prompt", "learner_confirmed"] = "review_prompt"


class CauseConfirmation(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    category: MistakeCategory
    cause: str = Field(min_length=1, max_length=1500)


class RemedialStep(BaseModel):
    task_id: str
    resource_type: str
    objective: str
    rationale: str
    estimated_minutes: int = 0


class MistakePlan(BaseModel):
    mistake_id: str
    remedial_goal: str
    steps: list[RemedialStep] = Field(default_factory=list)
    summary: str = ""
    strategy: str = "基于错因的复盘步骤建议"


class MistakeResource(BaseModel):
    resource_id: str
    mistake_id: str
    type: str
    title: str
    href: str = ""
    source_label: str = ""
    summary: str = ""
    reason: str = ""


class MistakeResourcePack(BaseModel):
    mistake_id: str
    resources: list[MistakeResource] = Field(default_factory=list)
    query: str = ""
    message: str = ""


class AttemptCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    answer: str = Field(min_length=1, max_length=12000)
    reflection: str = Field(min_length=1, max_length=3000)
    outcome: ReviewOutcome


class ReviewAttempt(AttemptCreate):
    attempt_id: str
    created_at: float


class PathLink(BaseModel):
    item_id: int
    goal_id: str
    step_id: str
    title: str


class PathInsertion(BaseModel):
    after_item_id: int = Field(gt=0)
    step_id: str = Field(min_length=1, max_length=80)


class MistakeAnalysis(BaseModel):
    origin: MistakeOrigin = Field(default_factory=MistakeOrigin)
    reflection: MistakeReflection | None = None
    remedial_plan: MistakePlan | None = None
    targeted_resources: MistakeResourcePack | None = None
    attempts: list[ReviewAttempt] = Field(default_factory=list)
    path_links: list[PathLink] = Field(default_factory=list)
    reviewed_at: float | None = None


class AnalysisPatch(BaseModel):
    reflection: MistakeReflection | None = None
    remedial_plan: MistakePlan | None = None
    targeted_resources: MistakeResourcePack | None = None


class MistakeItem(BaseModel):
    mistake_id: str
    user_id: str
    tenant_id: str
    question: str
    answer: str
    expected: str = ""
    concept: str = ""
    source_resource_id: str = ""
    status: MistakeStatus = "open"
    analysis: MistakeAnalysis = Field(default_factory=MistakeAnalysis)
    created_at: float = 0
    degraded: list[str] = Field(default_factory=list)


class MistakeList(BaseModel):
    items: list[MistakeItem] = Field(default_factory=list)
    degraded: list[str] = Field(default_factory=list)


class ReviewPatch(BaseModel):
    review_status: MistakeStatus
