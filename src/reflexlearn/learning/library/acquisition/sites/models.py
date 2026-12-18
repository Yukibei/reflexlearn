from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from ...publishing.models import CatalogInput
from reflexlearn.learning.recommendation.models import IndexReport

SiteKey = Literal["xiaolincoding", "liaoxuefeng", "aiinfraguide", "javaguide"]
ItemState = Literal["ready", "changed", "missing", "error"]
RunState = Literal["running", "completed", "partial", "failed", "interrupted"]


class SiteDefinition(BaseModel):
    model_config = ConfigDict(frozen=True)
    key: SiteKey
    name: str
    origin: str
    author: str
    roots: tuple[str, ...]
    prefixes: tuple[str, ...]
    excluded: tuple[str, ...] = ()
    excluded_pages: tuple[str, ...] = ()
    article_selector: str


class DirectoryLink(BaseModel):
    href: str
    title: str = ""
    path: list[str] = Field(default_factory=list)
    position: int = 0


class DiscoveryResult(BaseModel):
    links: list[DirectoryLink] = Field(default_factory=list)
    complete: bool = True
    notes: list[str] = Field(default_factory=list)


class PageSnapshot(BaseModel):
    value: CatalogInput
    path: list[str] = Field(default_factory=list)
    position: int = 0
    fingerprint: str
    etag: str = ""
    last_modified: str = ""


class SourceItem(BaseModel):
    source: SiteKey
    href: str
    title: str = ""
    path: list[str] = Field(default_factory=list)
    position: int = 0
    state: ItemState
    resource_id: str = ""
    catalog_state: str = ""
    catalog_version: int = 0
    note: str = ""
    checked_at: datetime | None = None
    snapshot: PageSnapshot | None = None
    applied_fingerprint: str = ""
    applied_version: int = 0


class ApplyResult(BaseModel):
    item: SourceItem
    index_report: IndexReport | None = None


class SyncRun(BaseModel):
    run_id: str
    source: SiteKey
    mode: Literal["full", "retry_errors"] = "full"
    state: RunState = "running"
    phase: str = "正在读取目录"
    total: int = 0
    processed: int = 0
    created: int = 0
    published: int = 0
    indexed: int = 0
    pending: int = 0
    unchanged: int = 0
    changed: int = 0
    failed: int = 0
    missing: int = 0
    excluded: int = 0
    discovery_complete: bool = False
    notes: list[str] = Field(default_factory=list)
    started_at: datetime | None = None
    finished_at: datetime | None = None


class SourceStatus(BaseModel):
    key: SiteKey
    name: str
    href: str
    total: int = 0
    published: int = 0
    changed: int = 0
    missing: int = 0
    errors: int = 0
    last_run: SyncRun | None = None


class SourcePage(BaseModel):
    items: list[SourceItem]
    total: int
    page: int
    page_size: int = 20


class SyncInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    publish_new: bool = False
    retry_errors: bool = False


class ApplyInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    publish_new: bool = False
    expected_version: int = Field(ge=1)


class Tutorial(BaseModel):
    course_id: str
    title: str
    source: SiteKey
    chapters: int


class TutorialChapter(BaseModel):
    source: SiteKey
    href: str
    title: str
    path: list[str]
    position: int
    resource_id: str


class TutorialPage(BaseModel):
    courses: list[Tutorial]
    chapters: list[TutorialChapter]
    total: int
    page: int
    page_size: int = 30
