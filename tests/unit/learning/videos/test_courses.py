import pytest

from reflexlearn.learning.videos.models import (
    VideoDetailPayload, VideoEpisodePayload, VideoPagePayload, VideoResponsePayload,
    VideoSeasonPayload, VideoSectionPayload, parse_video_course,
)


def test_multi_part_course_preserves_page_cid_and_duration() -> None:
    payload = VideoResponsePayload(code=0, data=VideoDetailPayload(
        bvid="BV1At411s7q1", title="Python 完整课程", pages=[
            VideoPagePayload(cid=100, page=1, part="环境准备", duration=300),
            VideoPagePayload(cid=101, page=2, part="条件分支", duration=650),
        ],
    ))
    course = parse_video_course(payload)
    assert course.kind == "parts" and len(course.chapters) == 2
    chapter = course.chapters[1]
    assert chapter.href.endswith("?p=2")
    assert "page=2&cid=101" in chapter.embed_url
    assert chapter.duration_seconds == 650


def test_collection_preserves_each_episode_video_id() -> None:
    payload = VideoResponsePayload(code=0, data=VideoDetailPayload(
        bvid="BV1At411s7q1", title="环境准备", ugc_season=VideoSeasonPayload(
            title="Python 系统课程", sections=[VideoSectionPayload(episodes=[
                VideoEpisodePayload(bvid="BV1At411s7q1", cid=100, title="环境准备"),
                VideoEpisodePayload(bvid="BV1ab411c7mV", cid=200, title="条件分支"),
            ])],
        ),
    ))
    course = parse_video_course(payload)
    assert course.kind == "collection"
    assert course.title == "Python 系统课程"
    assert course.chapters[1].bvid == "BV1ab411c7mV"


def test_unavailable_course_does_not_invent_chapters() -> None:
    with pytest.raises(ValueError, match="目录暂不可用"):
        parse_video_course(VideoResponsePayload(code=-404))
