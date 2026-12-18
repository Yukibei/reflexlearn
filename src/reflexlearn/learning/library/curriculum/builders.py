from __future__ import annotations

from pathlib import Path
from urllib.parse import urlsplit

from ..models import LibraryEntry


def external(
    key: str, title: str, kind: str, author: str, href: str, summary: str,
    tags: list[str], language: str, topic: str, *, published: str = "", minutes: int | None = None,
    level: str = "入门", note: str = "",
) -> LibraryEntry:
    return LibraryEntry(
        resource_id=f"catalog-{key}", catalog_id=f"catalog-{key}", type=kind, visibility="public",
        title=title, source_kind="blog" if kind == "blog" else "public_course" if kind == "oer" else "official",
        author=author, provider=urlsplit(href).hostname or "", href=href,
        summary=summary, content_preview=summary, tags=tags, language=language,
        source_label="原作者博客" if kind == "blog" else "课程视频" if kind == "external_video" else "公开课程章节" if kind == "oer" else "官方文档",
        origin="curated", checked_at="2026-11-07", published_at=published,
        estimated_minutes=minutes, usage_mode="redirect", source_policy="embed_or_redirect_only",
        topic_id=topic, level=level, version_note=note,
    )


def internal(key: str, title: str, kind: str, topic: str, summary: str, tags: list[str], level: str) -> LibraryEntry:
    return LibraryEntry(
        resource_id=f"catalog-{key}", catalog_id=f"catalog-{key}", type=kind, visibility="public",
        title=title, summary=summary, content_preview=summary, author="ReflexLearn 内容编辑",
        provider="本站", language="中文", tags=tags, source_kind="internal",
        source_label="本站原创练习" if kind == "quiz" else "本站原创知识卡",
        origin="editorial", checked_at="2026-11-07", usage_mode="internal", source_policy="original",
        topic_id=topic, level=level,
    )


def read_lesson(resource_id: str) -> str:
    if not resource_id.startswith("catalog-guide-") and not resource_id.startswith("catalog-practice-"):
        return ""
    prefix, slug = resource_id.removeprefix("catalog-").split("-", 1)
    if not slug or any(char not in "abcdefghijklmnopqrstuvwxyz-" for char in slug):
        return ""
    directory = "guides" if prefix == "guide" else "practice"
    path = Path(__file__).parent / directory / f"{slug}.md"
    return path.read_text(encoding="utf-8") if path.is_file() else ""
