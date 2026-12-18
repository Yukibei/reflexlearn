from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from reflexlearn.learning.library.publishing.models import CatalogCounts, ManagedCatalogEntry


class DailyCount(BaseModel):
    day: date
    count: int


class ManagementOverview(BaseModel):
    learner_count: int
    disabled_count: int
    goal_count: int
    resource_count: int
    completed_nodes: int
    published_announcements: int
    profile_count: int
    resources_by_type: dict[str, int]
    registrations: list[DailyCount]
    catalog_counts: CatalogCounts
    pending_resources: list[ManagedCatalogEntry]


class ManagedUser(BaseModel):
    user_id: str
    display_name: str
    role: str
    disabled: bool
    created_at: datetime
    last_login_at: datetime | None
    goal_count: int
    resource_count: int


class UserPage(BaseModel):
    items: list[ManagedUser]
    total: int
    page: int
    page_size: int


class AccountStatusInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    disabled: bool


class AnnouncementInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=120)
    content: str = Field(min_length=1, max_length=10000)
    expected_version: int | None = Field(default=None, ge=1)


class AnnouncementAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["publish", "withdraw"]
    expected_version: int = Field(ge=1)


class ManagedAnnouncement(BaseModel):
    announcement_id: int
    title: str
    content: str
    state: Literal["draft", "published", "withdrawn"]
    published_at: datetime
    updated_at: datetime
    version: int
    read_count: int


class AnnouncementPage(BaseModel):
    items: list[ManagedAnnouncement]
    total: int
    page: int
    page_size: int
