from datetime import date
from typing import Literal, Self
from urllib.parse import urlsplit, urlunsplit

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..publishing.models import CatalogInput


def canonical_link(href: str) -> str:
    parts = urlsplit(href)
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path.rstrip("/"),
                       parts.query, parts.fragment))


class SourceSpec(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    key: str = Field(pattern=r"^[a-z][a-z0-9-]{2,100}$")
    title: str = Field(min_length=1, max_length=200)
    type: Literal["external_video", "official_doc", "oer", "blog"]
    author: str
    href: str = ""
    source_page: str
    expected_title: str = Field(min_length=1)
    video_link_prefix: str = ""
    summary: str = Field(min_length=1, max_length=700)
    tags: list[str] = Field(min_length=1, max_length=8)
    language: str
    topic_id: str
    level: Literal["入门", "基础", "进阶", "深入"] = "基础"
    course_title: str = Field(default="", max_length=200)
    chapter_title: str = Field(default="", max_length=200)
    access_note: str = Field(default="", max_length=240)
    unit_ids: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_source(self) -> Self:
        if not self.href and not (self.type == "external_video" and self.video_link_prefix):
            raise ValueError("需要具体链接，或从官方课程页提取视频链接")
        for url in (self.source_page, self.href, self.video_link_prefix):
            if url and (urlsplit(url).scheme != "https" or not urlsplit(url).hostname):
                raise ValueError("收集来源必须使用HTTPS")
        return self


class SourceList(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[SourceSpec] = Field(min_length=1, max_length=250)


class CollectedItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key: str = Field(pattern=r"^[a-z][a-z0-9-]{2,100}$")
    source_page: str
    source_title: str
    checked_at: date
    verification: Literal["official_page", "official_course_listing"]
    value: CatalogInput


class CollectionFailure(BaseModel):
    key: str
    source_page: str
    reason: str


class CollectionReport(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[CollectedItem] = Field(default_factory=list, max_length=250)
    failures: list[CollectionFailure] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_duplicates(self) -> Self:
        if len({item.key for item in self.items}) != len(self.items):
            raise ValueError("收集清单存在重复标识")
        if len({canonical_link(item.value.href) for item in self.items}) != len(self.items):
            raise ValueError("收集清单存在重复链接")
        return self


class ImportReport(BaseModel):
    created: list[str] = Field(default_factory=list)
    skipped: list[str] = Field(default_factory=list)
    published: int = 0
    indexed: int = 0
    pending: int = 0
    disabled: int = 0
    failures: list[CollectionFailure] = Field(default_factory=list)
