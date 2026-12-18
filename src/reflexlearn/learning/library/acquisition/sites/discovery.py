import gzip
import logging
from collections import deque
from urllib.parse import urlsplit
from xml.etree import ElementTree

import httpx
from bs4 import BeautifulSoup, Tag

from .definitions import identity, is_article, site_url
from .http import SiteReader
from .models import DirectoryLink, DiscoveryResult

logger = logging.getLogger(__name__)


def link_path(anchor: Tag) -> list[str]:
    labels: list[str] = []
    for parent in anchor.parents:
        if not isinstance(parent, Tag) or parent.name in {"body", "html"}:
            break
        if parent.name in {"li", "section", "details"}:
            label = parent.find(["summary", "p", "button"], recursive=False) or parent.find("a", recursive=False)
            if label and label is not anchor:
                text = label.get_text(" ", strip=True)
                if 1 < len(text) < 80:
                    labels.insert(0, text)
    return list(dict.fromkeys(labels))[-5:]


async def discover(reader: SiteReader) -> DiscoveryResult:
    site, result = reader.site, DiscoveryResult()
    found: dict[str, DirectoryLink] = {}
    maps = deque(reader.sitemaps or [site.origin + "/sitemap.xml"])
    visited: set[str] = set()
    sitemap_ok = False
    while maps:
        href = site_url(site, maps.popleft())
        if not href or href in visited:
            continue
        visited.add(href)
        if len(visited) > 128:
            result.complete = False
            result.notes.append("站点地图层级超过保护上限，未将本轮标记为完整同步")
            break
        try:
            response = await reader.fetch(href)
            if response.status_code == 404 or response.url.path.endswith("/404.html"):
                continue
            response.raise_for_status()
            content = response.content
            if content.startswith(b"\x1f\x8b"):
                content = gzip.decompress(content)
            if b"<!DOCTYPE" in content.upper() or len(content) > 12 * 1024 * 1024:
                raise ValueError("站点地图格式或大小不适合收录")
            root = ElementTree.fromstring(content)
            tag = root.tag.rsplit("}", 1)[-1]
            if tag not in {"sitemapindex", "urlset"}:
                raise ValueError("来源未返回有效站点地图")
            sitemap_ok = True
            for loc in root.iter():
                if loc.tag.rsplit("}", 1)[-1] != "loc" or not loc.text:
                    continue
                url = site_url(site, loc.text.strip())
                if tag == "sitemapindex":
                    maps.append(url)
                elif is_article(site, url):
                    found.setdefault(identity(site, url), DirectoryLink(href=url, position=1_000_000 + len(found)))
        except (httpx.HTTPError, ValueError, PermissionError, ElementTree.ParseError, OSError) as cause:
            result.complete = False
            result.notes.append(f"站点地图读取失败：{href}；{str(cause)[:160]}")
    roots = deque(site_url(site, root) for root in site.roots)
    scanned: set[str] = set()
    redirected: set[str] = set()
    position = 0
    while roots:
        href = roots.popleft()
        if not href or identity(site, href) in scanned:
            continue
        scanned.add(identity(site, href))
        try:
            response = await reader.fetch(href)
            response.raise_for_status()
            resolved = site_url(site, str(response.url))
            if identity(site, resolved) != identity(site, href):
                redirected.add(identity(site, href))
                found.pop(identity(site, href), None)
            soup = BeautifulSoup(response.text, "html.parser")
            for anchor in soup.select("a[href]"):
                url = site_url(site, str(anchor.get("href", "")), str(response.url))
                label = anchor.get_text(" ", strip=True)
                if not is_article(site, url) or not label:
                    continue
                key = identity(site, url)
                if key in redirected:
                    continue
                if key not in found or not found[key].title:
                    found[key] = DirectoryLink(href=url, title=label[:200], path=link_path(anchor),
                                               position=position)
                    position += 1
                path = urlsplit(url).path
                parts = path.strip("/").split("/")
                landing = ((site.key == "liaoxuefeng" and len(parts) <= 3)
                           or (site.key == "aiinfraguide" and len(parts) == 2)
                           or (site.key == "xiaolincoding" and len(parts) == 1))
                if landing:
                    roots.append(url)
        except (httpx.HTTPError, ValueError, PermissionError) as cause:
            result.complete = False
            result.notes.append(f"教程目录读取失败：{href}；{str(cause)[:160]}")
    if not sitemap_ok:
        result.notes.append("覆盖范围为作者公开教程导航；未提供有效站点地图，不声称覆盖未列出的页面")
    result.links = [link for key, link in found.items() if key not in redirected]
    logger.info("站点 %s 发现 %s 个候选，目录完整=%s", site.key, len(result.links), result.complete)
    return result
