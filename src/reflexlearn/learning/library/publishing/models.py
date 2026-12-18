from datetime import datetime
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..curriculum.units import TOPICS, UNITS
from ..models import CreateResource, LibraryEntry
from reflexlearn.learning.recommendation.models import IndexReport


CatalogState = Literal["draft", "published", "withdrawn"]


class CatalogInput(CreateResource):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    catalog_id: Literal[""] = ""
    title: str = Field(min_length=1, max_length=200)
    summary: str = Field(min_length=1, max_length=1000)
    author: str = Field(min_length=1, max_length=120)
    version_note: str = Field(default="", max_length=300)
    topic_id: str
    level: Literal["入门", "基础", "进阶", "深入"] = "入门"
    unit_ids: list[str] = Field(default_factory=list, max_length=20)
    expected_version: int | None = Field(default=None, ge=1)

    @model_validator(mode="after")
    def validate_classification(self) -> Self:
        if self.topic_id not in {topic.topic_id for topic in TOPICS}:
            raise ValueError("请选择有效的资源分类")
        allowed = {unit.unit_id for unit in UNITS if unit.topic_id == self.topic_id}
        if not set(self.unit_ids) <= allowed or len(set(self.unit_ids)) != len(self.unit_ids):
            raise ValueError("学习单元必须属于所选分类且不能重复")
        return self


class CatalogAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["publish", "withdraw"]
    expected_version: int = Field(ge=1)


class ManagedCatalogEntry(BaseModel):
    resource: LibraryEntry
    state: CatalogState
    version: int
    unit_ids: list[str]
    updated_at: datetime
    updated_by: str
    saved_count: int = 0


class ManagedCatalogDetail(ManagedCatalogEntry):
    content: str
    index_report: IndexReport | None = None


class CatalogCounts(BaseModel):
    draft: int = 0
    published: int = 0
    withdrawn: int = 0


class CatalogPage(BaseModel):
    items: list[ManagedCatalogEntry]
    total: int
    page: int
    page_size: int = 12
    counts: CatalogCounts
