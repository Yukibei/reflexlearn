from pydantic import BaseModel, Field


class VideoSearchItem(BaseModel):
    bvid: str = ""
    title: str = ""
    author: str = ""
    duration: str = ""
    description: str = ""
    pubdate: int | None = None


class VideoSearchData(BaseModel):
    result: list[VideoSearchItem] = Field(default_factory=list)


class VideoSearchResponse(BaseModel):
    code: int
    data: VideoSearchData | None = None
