from __future__ import annotations

from datetime import date
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, computed_field, field_validator, model_validator

from .links import validate_resource_link
from .sources import SourceKey, source_for_link
from .curriculum.models import LearningUnit, LessonContent, LibraryTopic


ResourceKind = Literal["doc", "quiz", "code", "blog", "official_doc", "oer", "external_video", "reading"]


class ResourceMetadata(BaseModel):
    title: str = ""
    topic_id: str = ""
    level: str = ""
    version_note: str = ""
    source_kind: str = "internal"
    summary: str = ""
    author: str = ""
    provider: str = ""
    source_label: str = ""
    href: str = ""
    embed_url: str = ""
    language: str = ""
    tags: list[str] = Field(default_factory=list)
    estimated_minutes: int | None = None
    reason: str = ""
    origin: str = ""
    knowledge_doc_id: str = ""
    catalog_id: str = ""
    candidate_id: str = ""
    published_at: str = ""
    checked_at: str = ""
    learning_note: str = ""
    course_id: str = ""
    course_title: str = ""
    chapter_title: str = ""
    chapter_count: int = 0
    access_note: str = ""
    usage_mode: str = "personal"
    source_policy: str = "user_provided"

    @field_validator("*", mode="before")
    @classmethod
    def normalize_optional_metadata(cls, value: object, info: ValidationInfo) -> object:
        if value is None and info.field_name != "estimated_minutes":
            return [] if info.field_name == "tags" else 0 if info.field_name == "chapter_count" else ""
        return value


class LibraryEntry(ResourceMetadata):
    resource_id: str
    type: str
    visibility: str = "private"
    content_preview: str = ""
    concept: str = ""
    study_status: str = "unread"
    saved_resource_id: str = ""

    @computed_field
    @property
    def source_key(self) -> SourceKey:
        return source_for_link(self.href)


class CatalogDetail(BaseModel):
    resource: LibraryEntry
    units: list[LearningUnit]
    content: str = ""


class UnitDetail(BaseModel):
    unit: LearningUnit
    prerequisites: list[LearningUnit]
    resources: list[LibraryEntry]
    lessons: list[LessonContent]


class LibraryOverview(BaseModel):
    catalog: list[LibraryEntry]
    topics: list[LibraryTopic]
    units: list[LearningUnit]
    items: list[LibraryEntry] = Field(default_factory=list)
    total: int = 0
    degraded: list[str] = Field(default_factory=list)


class CreateResource(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    catalog_id: str = Field(default="", max_length=160)
    type: ResourceKind = "blog"
    title: str = Field(default="", max_length=200)
    summary: str = Field(default="", max_length=1000)
    author: str = Field(default="", max_length=120)
    language: str = Field(default="", max_length=30)
    tags: list[str] = Field(default_factory=list, max_length=8)
    href: str = Field(default="", max_length=2000)
    content: str = Field(default="", max_length=60000)
    source_published_at: date | None = None
    estimated_minutes: int | None = Field(default=None, gt=0, le=10080)
    course_id: str = Field(default="", max_length=120)
    course_title: str = Field(default="", max_length=200)
    chapter_title: str = Field(default="", max_length=200)
    chapter_count: int = Field(default=0, ge=0, le=20000)
    access_note: str = Field(default="", max_length=240)

    @model_validator(mode="after")
    def validate_content(self) -> Self:
        if self.catalog_id:
            return self
        if not self.title:
            raise ValueError("请填写资料标题")
        if any(not tag or len(tag) > 40 for tag in self.tags):
            raise ValueError("标签长度应为1至40字")
        if self.type in {"doc", "quiz", "code"}:
            if not self.content or self.href:
                raise ValueError("站内内容需要正文，外部资料请选择对应类型")
        else:
            self.href = validate_resource_link(self.href)
            if self.content:
                raise ValueError("外部资料只填写自己的摘要，正文请在原平台阅读")
        return self


class ResourceNote(BaseModel):
    note: str = Field(max_length=12000)


class ResourceSaved(BaseModel):
    resource_id: str
    duplicate: bool = False


class ResourceNoteResult(BaseModel):
    saved: bool = True
