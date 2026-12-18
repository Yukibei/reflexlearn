import asyncio
import time
import re
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup

from .definitions import site_url
from .models import PageSnapshot, SiteDefinition

AGENT = "ReflexLearnCatalog"
MAX_BYTES = 6 * 1024 * 1024


class SiteReader:
    def __init__(self, site: SiteDefinition) -> None:
        self.site = site
        self.client = httpx.AsyncClient(timeout=25, headers={"User-Agent": AGENT + "/1.0"})
        self.robots = RobotFileParser()
        self.delay = 0.4
        self.last_request = 0.0
        self.sitemaps: list[str] = []

    async def __aenter__(self) -> "SiteReader":
        try:
            response = await self.fetch(self.site.origin + "/robots.txt", robots=False)
            if response.status_code == 404:
                self.robots.parse([])
            else:
                response.raise_for_status()
                self.robots.parse(response.text.splitlines())
                self.sitemaps = self.robots.site_maps() or []
                self.delay = max(self.delay, float(self.robots.crawl_delay(AGENT) or 0))
            return self
        except BaseException:
            await self.client.aclose()
            raise

    async def __aexit__(self, *_: object) -> None:
        await self.client.aclose()

    async def fetch(self, href: str, previous: PageSnapshot | None = None, *, robots: bool = True) -> httpx.Response:
        url = site_url(self.site, href)
        headers: dict[str, str] = {}
        if previous:
            if previous.etag:
                headers["If-None-Match"] = previous.etag
            if previous.last_modified:
                headers["If-Modified-Since"] = previous.last_modified
        for _ in range(6):
            if not url:
                raise ValueError("来源跳转到了本站范围之外")
            if robots and not self.robots.can_fetch(AGENT, url):
                raise PermissionError("来源 robots.txt 不允许收录此路径")
            await asyncio.sleep(max(0, self.delay - (time.monotonic() - self.last_request)))
            self.last_request = time.monotonic()
            async with self.client.stream("GET", url, headers=headers) as streamed:
                data = bytearray()
                async for chunk in streamed.aiter_bytes():
                    data.extend(chunk)
                    if len(data) > MAX_BYTES:
                        raise ValueError("来源页面超出元信息收录大小限制")
                response_headers = streamed.headers.copy()
                response_headers.pop("content-encoding", None)
                response_headers.pop("content-length", None)
                response = httpx.Response(streamed.status_code, headers=response_headers,
                                          content=bytes(data), request=streamed.request)
            target = response.headers.get("location", "") if response.is_redirect else ""
            if response.status_code == 200 and "text/html" in response.headers.get("content-type", ""):
                refresh = BeautifulSoup(response.text, "html.parser").find("meta", attrs={"http-equiv": re.compile("^refresh$", re.I)})
                match = re.search(r"""url\s*=\s*['"]?([^'";]+)""", str(refresh.get("content", "")), re.I) if refresh else None
                if match:
                    target = match.group(1).strip()
            if target:
                url = site_url(self.site, target, url)
                headers = {}
                continue
            return response
        raise ValueError("来源跳转次数过多")
