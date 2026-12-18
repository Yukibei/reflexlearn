from __future__ import annotations

from pydantic import BaseModel, Field


class LibraryTopic(BaseModel):
    topic_id: str
    title: str
    description: str


class LearningUnit(BaseModel):
    unit_id: str
    topic_id: str
    title: str
    summary: str
    level: str
    prerequisites: list[str] = Field(default_factory=list)
    outcomes: list[str]
    resource_ids: list[str]
    evidence: str


class LessonContent(BaseModel):
    resource_id: str
    content: str
