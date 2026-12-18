from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class VideoChapter(BaseModel):
    bvid: str
    page: int = Field(default=1, ge=1)
    cid: int = Field(ge=1)
    title: str
    duration_seconds: int | None = Field(default=None, ge=0)

    @property
    def href(self) -> str:
        return f"https://www.bilibili.com/video/{self.bvid}?p={self.page}"

    @property
    def embed_url(self) -> str:
        return f"https://player.bilibili.com/player.html?bvid={self.bvid}&page={self.page}&cid={self.cid}"


class VideoCourse(BaseModel):
    bvid: str
    title: str
    author: str = ""
    kind: Literal["single", "parts", "collection"] = "single"
    chapters: list[VideoChapter] = Field(default_factory=list)


class VideoPagePayload(BaseModel):
    cid: int = Field(ge=1)
    page: int = Field(ge=1)
    part: str
    duration: int | None = Field(default=None, ge=0)


class VideoOwnerPayload(BaseModel):
    name: str = ""


class VideoArcPayload(BaseModel):
    bvid: str = ""
    cid: int | None = None
    title: str = ""
    duration: int | None = Field(default=None, ge=0)


class VideoEpisodePayload(BaseModel):
    bvid: str = ""
    cid: int | None = None
    title: str = ""
    arc: VideoArcPayload = Field(default_factory=VideoArcPayload)


class VideoSectionPayload(BaseModel):
    episodes: list[VideoEpisodePayload] = Field(default_factory=list)


class VideoSeasonPayload(BaseModel):
    title: str = ""
    sections: list[VideoSectionPayload] = Field(default_factory=list)


class VideoDetailPayload(BaseModel):
    bvid: str
    title: str
    owner: VideoOwnerPayload = Field(default_factory=VideoOwnerPayload)
    pages: list[VideoPagePayload] = Field(default_factory=list)
    ugc_season: VideoSeasonPayload | None = None


class VideoResponsePayload(BaseModel):
    code: int
    data: VideoDetailPayload | None = None


def parse_video_course(payload: object) -> VideoCourse:
    response = VideoResponsePayload.model_validate(payload)
    data = response.data
    if response.code != 0 or data is None:
        raise ValueError("课程目录暂不可用")
    chapters = [VideoChapter(bvid=data.bvid, page=page.page, cid=page.cid,
                             title=page.part, duration_seconds=page.duration) for page in data.pages]
    course = VideoCourse(bvid=data.bvid, title=data.title, author=data.owner.name,
                         kind="parts" if len(chapters) > 1 else "single", chapters=chapters)
    if course.kind == "parts" or data.ugc_season is None:
        return course
    episodes: list[VideoChapter] = []
    seen: set[tuple[str, int]] = set()
    for section in data.ugc_season.sections:
        for episode in section.episodes:
            bvid, cid = episode.bvid or episode.arc.bvid, episode.cid or episode.arc.cid
            title = episode.title or episode.arc.title
            if not bvid or not cid or not title or (bvid, cid) in seen:
                continue
            seen.add((bvid, cid))
            episodes.append(VideoChapter(bvid=bvid, cid=cid, title=title,
                                         duration_seconds=episode.arc.duration))
    if len(episodes) > 1:
        course.title = data.ugc_season.title or data.title
        course.kind, course.chapters = "collection", episodes
    return course
