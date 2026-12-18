import asyncio
import math
import re

from pydantic import BaseModel, Field

from reflexlearn.learning.bilibili_search import BiliSearchClient, BiliVideo
from reflexlearn.learning.videos.models import VideoChapter, VideoCourse
from ..recall import matches_online_topic, terms


class VideoRecall(BaseModel):
    videos: list[BiliVideo] = Field(default_factory=list)
    unavailable: bool = False
    chapters_unavailable: bool = False


def matching_chapters(course: VideoCourse, queries: list[str]) -> list[VideoChapter]:
    matches: list[tuple[int, VideoChapter]] = []
    for chapter in course.chapters:
        chapter_terms = set(terms(chapter.title))
        scores: list[int] = []
        for query in queries:
            tokens = terms(query)
            concepts = [token for token in tokens if not token.isascii()]
            focus = concepts or (tokens[1:] if len(tokens) > 1 else tokens)
            if matches_online_topic(course.title + " " + chapter.title, query):
                scores.append(len(chapter_terms.intersection(focus)))
        if scores and max(scores) > 0:
            matches.append((max(scores), chapter))
    return [chapter for _, chapter in sorted(matches, key=lambda pair: -pair[0])[:2]]


async def recall_videos(client: BiliSearchClient, queries: list[str]) -> VideoRecall:
    result = VideoRecall()
    searches = await asyncio.gather(*[
        asyncio.wait_for(client.search_videos(query, limit=20), 6) for query in queries
    ], return_exceptions=True)
    candidates: list[BiliVideo] = []
    seen: set[str] = set()
    for response in searches:
        if response is None or isinstance(response, BaseException):
            result.unavailable = True
            continue
        for video in response:
            if video.bvid not in seen:
                seen.add(video.bvid)
                candidates.append(video)
    direct = [video for video in candidates if any(matches_online_topic(
        video.title + " " + video.description, query,
    ) for query in queries)]
    courses = [video for video in candidates if re.search(r"教程|课程|全集|全套|零基础|入门到|[百千\d]+[集讲课]|course", video.title, re.I)
               and any(set(terms(query)).intersection(terms(video.title)) for query in queries)][:3]
    details = await asyncio.gather(*[
        asyncio.wait_for(client.video_course(video.bvid), 4) for video in courses
    ], return_exceptions=True)
    chapter_videos: list[BiliVideo] = []
    for video, course in zip(courses, details, strict=True):
        if course is None or isinstance(course, BaseException):
            result.chapters_unavailable = True
            continue
        for chapter in matching_chapters(course, queries):
            chapter_videos.append(video.model_copy(update={
                "published_at": video.published_at if chapter.bvid == video.bvid else "",
                "bvid": chapter.bvid, "title": f"{course.title} · {chapter.title}"[:200],
                "course_id": "bilibili:" + course.bvid,
                "course_title": course.title, "chapter_title": chapter.title,
                "chapter_count": len(course.chapters), "page": chapter.page, "cid": chapter.cid,
                "duration_minutes": math.ceil(chapter.duration_seconds / 60) if chapter.duration_seconds else None,
            }))
        for item in direct:
            if item.bvid == video.bvid:
                item.course_id = "bilibili:" + course.bvid
                item.course_title, item.chapter_count = course.title, len(course.chapters)
    selected: set[tuple[str, int]] = set()
    for video in [*chapter_videos, *direct]:
        key = (video.bvid, video.page)
        if key not in selected:
            selected.add(key)
            result.videos.append(video)
        if len(result.videos) == 6:
            break
    return result
