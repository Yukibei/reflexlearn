from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator
from reflexlearn.learning.coaching.models import TutorMemory
from reflexlearn.learning.library.sources import LanguagePreference, SourceKey

from .avatar import validate_avatar


class DossierModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class KnowledgeAxis(DossierModel):
    concept: str = Field(min_length=1, max_length=60)
    level: int | None = Field(default=None, ge=0, le=4)
    evidence: str = Field(default="", max_length=500)


class LearningPreferences(DossierModel):
    formats: list[Literal["doc", "video", "code", "quiz", "mindmap", "reading"]] = Field(default_factory=list, max_length=6)
    weekly_minutes: int | None = Field(default=None, ge=15, le=4200)
    language: LanguagePreference | None = None
    preferred_sources: list[SourceKey] = Field(default_factory=list, max_length=6)
    note: str = Field(default="", max_length=1000)


class DossierInput(DossierModel):
    expected_version: int = Field(ge=0)
    knowledge: list[KnowledgeAxis] = Field(default_factory=list, max_length=6)
    preferences: LearningPreferences = Field(default_factory=LearningPreferences)

    @field_validator("knowledge")
    @classmethod
    def unique_concepts(cls, axes: list[KnowledgeAxis]) -> list[KnowledgeAxis]:
        if len({axis.concept.casefold() for axis in axes}) != len(axes):
            raise ValueError("知识维度不能重复")
        if any(axis.level is not None and not axis.evidence for axis in axes):
            raise ValueError("自评需要填写依据")
        return axes


class Dossier(DossierModel):
    goal_id: str
    goal: str
    version: int = 0
    saved_at: datetime | None = None
    knowledge: list[KnowledgeAxis] = Field(default_factory=list)
    preferences: LearningPreferences = Field(default_factory=LearningPreferences)


class AgentReceipt(DossierModel):
    run_id: str
    session_id: str
    version: int
    created_at: datetime
    nodes: list[str] = Field(default_factory=list)


class ProfileWorkspace(DossierModel):
    dossier: Dossier | None = None
    receipts: list[AgentReceipt] = Field(default_factory=list)
    memories: list[TutorMemory] = Field(default_factory=list)


class AccountDetails(DossierModel):
    display_name: str = Field(default="", max_length=40)
    bio: str = Field(default="", max_length=240)
    avatar: Literal["initial", "sun", "leaf", "book"] = "initial"
    avatar_image: str = Field(default="", max_length=240_023)
    headline: str = Field(default="", max_length=80)
    organization: str = Field(default="", max_length=80)

    @field_validator("avatar_image")
    @classmethod
    def valid_avatar_image(cls, value: str) -> str:
        return validate_avatar(value)


class AccountInfo(AccountDetails):
    user_id: str
    role: str


class Announcement(DossierModel):
    announcement_id: int
    title: str
    content: str
    published_at: datetime
    read_at: datetime | None = None


class AnnouncementList(DossierModel):
    items: list[Announcement] = Field(default_factory=list)
    unread: int = 0
