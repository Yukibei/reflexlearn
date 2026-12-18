import argparse
import asyncio
from urllib.parse import urljoin, urlsplit

import httpx
from bs4 import BeautifulSoup

from reflexlearn.common.logging import configure_logging


async def inspect(client: httpx.AsyncClient, url: str, pages: bool = False) -> None:
    response = await client.get(url)
    response.raise_for_status()
    if "api.bilibili.com" in url:
        from reflexlearn.learning.videos.models import parse_video_course
        course = parse_video_course(response.json())
        print(course.title, course.author)
        for chapter in course.chapters:
            if any(word in chapter.title for word in ("函数", "循环", "列表", "字典", "文件", "异常", "面向对象")):
                print(chapter.page, chapter.title, chapter.href)
        return
    soup = BeautifulSoup(response.text, "html.parser")
    print(f"SOURCE {response.url}: {soup.title.get_text(strip=True) if soup.title else ''}")
    for anchor in soup.select("a[href]"):
        href = str(anchor.get("href", ""))
        if pages:
            resolved = urljoin(str(response.url), href)
            label = anchor.get_text(" ", strip=True)
            if label and urlsplit(resolved).hostname == response.url.host and "#" not in resolved:
                print(label[:120], resolved)
        elif any(host in href for host in ("bilibili.com/video", "youtu.be", "youtube.com/watch", ".mp4")):
            context = next((parent.get_text(" ", strip=True) for parent in anchor.parents
                            if parent.name not in {"html", "body"} and len(parent.get_text(strip=True)) > 12), "")
            print(context[:180], href)


async def main() -> None:
    parser = argparse.ArgumentParser(description="核对来源页面的文章或视频链接")
    parser.add_argument("--pages", action="store_true", help="列出同站文章与教程链接")
    parser.add_argument("urls", nargs="+")
    args = parser.parse_args()
    configure_logging()
    async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
        for url in args.urls:
            await inspect(client, url, args.pages)


if __name__ == "__main__":
    asyncio.run(main())
