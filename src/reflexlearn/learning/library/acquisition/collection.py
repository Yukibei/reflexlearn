import asyncio
from datetime import date

import httpx
from bs4 import BeautifulSoup

from ..publishing.models import CatalogInput
from .models import CollectedItem, CollectionFailure, CollectionReport, SourceSpec, canonical_link


async def collect_sources(sources: list[SourceSpec]) -> CollectionReport:
    report = CollectionReport()
    pages: dict[str, str] = {}
    async with httpx.AsyncClient(timeout=25, follow_redirects=True) as client:
        for source in sources:
            try:
                if source.source_page not in pages:
                    response = await client.get(source.source_page)
                    response.raise_for_status()
                    if "text/html" not in response.headers.get("content-type", ""):
                        raise ValueError("来源没有返回HTML页面")
                    pages[source.source_page] = response.text
                    await asyncio.sleep(0.15)
                soup = BeautifulSoup(pages[source.source_page], "html.parser")
                title = soup.title.get_text(" ", strip=True) if soup.title else ""
                if source.expected_title.casefold() not in title.casefold():
                    raise ValueError(f"来源标题不符：{title[:120]}")
                href = source.href
                if source.video_link_prefix:
                    links = {str(anchor.get("href")) for anchor in soup.select("a[href]")
                             if str(anchor.get("href", "")).startswith(source.video_link_prefix)}
                    if len(links) != 1:
                        raise ValueError("课程页视频链接缺失或不唯一，需要人工核对")
                    href = links.pop()
                elif canonical_link(href) != canonical_link(source.source_page):
                    links = {canonical_link(str(anchor.get("href"))) for anchor in soup.select("a[href]")}
                    if canonical_link(href) not in links:
                        raise ValueError("官方来源页未列出该链接")
                listing = source.type == "external_video"
                note = (f"来源核对 {date.today()}：{source.source_page}；"
                        + ("官方课程页列出的视频，未验播。" if listing else "核对来源页，未转载站外正文。"))
                value = CatalogInput(
                    title=source.title, type=source.type, author=source.author, href=href,
                    summary=source.summary, tags=source.tags, language=source.language,
                    topic_id=source.topic_id, level=source.level, unit_ids=source.unit_ids,
                    version_note=note, course_title=source.course_title,
                    chapter_title=source.chapter_title, access_note=source.access_note,
                )
                report.items.append(CollectedItem(
                    key=source.key, source_page=source.source_page, source_title=title,
                    checked_at=date.today(), value=value,
                    verification="official_course_listing" if listing else "official_page",
                ))
                print(f"已核对 {source.key}: {href}", flush=True)
            except (httpx.HTTPError, ValueError) as cause:
                report.failures.append(CollectionFailure(
                    key=source.key, source_page=source.source_page, reason=str(cause) or type(cause).__name__,
                ))
                print(f"未收录 {source.key}: {cause}", flush=True)
    return CollectionReport.model_validate(report.model_dump())
