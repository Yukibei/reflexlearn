from __future__ import annotations

from datetime import datetime
from typing import Literal, TypedDict

from pydantic import BaseModel, ConfigDict, Field, field_validator


DocumentStatus = Literal["queued", "processing", "ready", "partial", "failed", "unavailable"]


class DocumentSection(BaseModel):
    heading: str
    text: str


class DocumentBody(BaseModel):
    sections: list[DocumentSection] = Field(default_factory=list)


class DocumentRecord(BaseModel):
    doc_id: str
    title: str
    course_id: str = ""
    format: str = ""
    visibility: str = "private"
    created_at: datetime | None = None
    status: DocumentStatus = "unavailable"
    indexed_chunks: int = 0
    section_count: int = 0
    tags: list[str] = Field(default_factory=list)
    collection: str = ""
    message: str = ""


class DocumentDetail(DocumentRecord):
    sections: list[DocumentSection] = Field(default_factory=list)
    note: str = ""


class DocumentOverview(BaseModel):
    items: list[DocumentRecord]


class DocumentEdit(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    collection: str = Field(default="", max_length=60)
    tags: list[str] = Field(default_factory=list, max_length=8)

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, value: list[str]) -> list[str]:
        tags = list(dict.fromkeys(tag.strip() for tag in value if tag.strip()))
        if any(len(tag) > 40 for tag in tags):
            raise ValueError("标签不能超过40字")
        return tags


class DocumentNote(BaseModel):
    note: str = Field(max_length=12000)


class DocumentQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=1200)
    section: int = Field(ge=0)
    action: Literal["ask", "explain", "summarize", "practice"] = "ask"


class DocumentCitation(BaseModel):
    section: int
    heading: str
    excerpt: str


class DocumentAnswer(BaseModel):
    text: str
    citations: list[DocumentCitation]
    truncated: bool = False


class ModelMessage(TypedDict):
    role: str
    content: str
