from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from reflexlearn.learning.today.models import TodaySummary

SkillName = Literal["coach", "clarify", "explain", "practice", "review", "interview"]
RequestedSkill = Literal["auto"] | SkillName
ToolName = Literal["current_learning", "goal_resources", "recommended_resources", "confirmed_memories", "account_reviews"]
MemoryStatus = Literal["pending", "confirmed", "rejected", "forgotten"]


class TutorModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class MemoryDraft(TutorModel):
    kind: Literal["preference", "difficulty", "commitment"]
    scope: Literal["account", "goal"]
    content: str = Field(min_length=2, max_length=240)
    evidence: str = Field(min_length=2, max_length=400)


class TutorMemory(MemoryDraft):
    memory_id: str
    turn_id: str
    goal_id: int | None
    status: MemoryStatus
    version: int
    created_at: datetime


class MemoryReview(TutorModel):
    status: Literal["confirmed", "rejected", "forgotten"]
    version: int = Field(ge=1)
    content: str | None = Field(default=None, min_length=2, max_length=240)


class TutorContext(TutorModel):
    today: TodaySummary
    memories: list[TutorMemory] = Field(default_factory=list)
    opening: str
    confirmed_profile: str = ""


class TutorRequest(TutorModel):
    message: str = Field(min_length=1, max_length=6000)
    session_id: str = Field(default="", max_length=128)
    goal_id: str = Field(default="", max_length=24)
    skill: RequestedSkill = "auto"


class ToolResult(TutorModel):
    name: ToolName
    summary: str


class SkillSelection(TutorModel):
    skill: SkillName
    tools: list[ToolName] = Field(default_factory=list, max_length=5)


class ModelReply(TutorModel):
    answer: str = Field(min_length=1, max_length=6000)
    memories: list[MemoryDraft] = Field(default_factory=list, max_length=3)


class StoredTurn(TutorModel):
    turn_id: str
    user_message: str
    assistant_message: str
    skill: SkillName
    created_at: datetime


class TutorHistory(TutorModel):
    turns: list[StoredTurn] = Field(default_factory=list)


class TutorStep(TutorModel):
    step: str
    detail: str


class SessionEvent(TutorModel):
    session_id: str


class AnswerEvent(TutorModel):
    content: str


class DoneEvent(TutorModel):
    status: Literal["completed", "failed", "blocked"]
    saved: bool = False
    degraded: bool = False


class ErrorEvent(TutorModel):
    error: str
