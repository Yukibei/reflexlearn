from __future__ import annotations

from datetime import datetime
from typing import Literal, Self
from reflexlearn.learning.library.links import validate_resource_link

from pydantic import BaseModel, ConfigDict, Field, model_validator


class MaterialInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    resource_id: str = Field(default="", pattern=r"^\d*$", max_length=16)
    type: Literal["doc", "quiz", "code", "external_video", "reading", "official_doc"] = "doc"
    title: str = Field(default="", max_length=200)
    content: str = Field(default="", max_length=60000)
    href: str = Field(default="", max_length=2000)
    estimated_minutes: int | None = Field(default=None, gt=0, le=600)

    @model_validator(mode="after")
    def check_material(self) -> Self:
        if self.resource_id:
            return self
        if not self.title:
            raise ValueError("请填写资源标题")
        if self.type in {"external_video", "reading", "official_doc"}:
            self.href = validate_resource_link(self.href)
        elif not self.content:
            raise ValueError("站内资料需要正文内容")
        return self


class MaterialMetadata(BaseModel):
    title: str
    provider: str = ""
    source_label: str
    href: str = ""
    embed_url: str = ""
    estimated_minutes: int | None = None
    source_policy: str
    usage_mode: str
    origin: str = "node_material"


class NodeFeedback(BaseModel):
    basis: Literal["self_report"] = "self_report"
    note: str = Field(default="", max_length=2000)
    resource_ids: list[str] = Field(default_factory=list)
    recorded_at: datetime


class NodeCompletionInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    status: Literal["not_started", "in_progress", "done"]
    note: str = Field(default="", max_length=2000)
    resource_ids: list[str] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def require_completion_note(self) -> Self:
        if self.status == "done" and len(self.note) < 5:
            raise ValueError("请至少用5个字记录本次学习收获或实践情况")
        return self


class MaterialSaved(BaseModel):
    resource_id: str
    item_id: int


class NodeOutlineInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    knowledge_points: list[str] = Field(default_factory=list, max_length=12)
    objective: str = Field(max_length=2000)

    @model_validator(mode="after")
    def clean_points(self) -> Self:
        self.knowledge_points = list(dict.fromkeys(point.strip() for point in self.knowledge_points if point.strip()))
        if any(len(point) > 120 for point in self.knowledge_points):
            raise ValueError("每个知识点最多120个字")
        return self
