import argparse
import asyncio
import logging
from pathlib import Path

from reflexlearn.common.db import lifespan_db
from reflexlearn.common.logging import configure_logging
from reflexlearn.learning.library.acquisition.sites.definitions import SITES
from reflexlearn.learning.library.acquisition.sites.discovery import discover
from reflexlearn.learning.library.acquisition.sites.http import SiteReader


async def main() -> None:
    configure_logging()
    parser = argparse.ArgumentParser(description="按作者站目录发现公开教程，并执行增量同步")
    parser.add_argument("action", choices=["discover", "inspect", "sync"])
    parser.add_argument("source", choices=[*SITES, "all"])
    parser.add_argument("--retry-errors", action="store_true", help="仅复核当前错误记录，不重新扫描整站目录")
    parser.add_argument("--url", default="", help="inspect 时核对一个实际页面的标题与正文区域")
    parser.add_argument("--publish", action="store_true", help="核对后发布新增资料；不自动覆盖人工修改")
    args = parser.parse_args()
    sites = list(SITES.values()) if args.source == "all" else [SITES[args.source]]
    failed: list[str] = []
    async with lifespan_db():
        for site in sites:
            if args.action == "inspect":
                from bs4 import BeautifulSoup
                async with SiteReader(site) as reader:
                    response = await reader.fetch(args.url or site.origin + site.roots[0])
                if response.url.path.endswith(".xml"):
                    from collections import Counter
                    from urllib.parse import urlsplit
                    from xml.etree import ElementTree
                    root = ElementTree.fromstring(response.content)
                    sections = Counter(urlsplit(node.text or "").path.strip("/").split("/")[0] for node in root.iter() if node.tag.rsplit("}", 1)[-1] == "loc")
                    print(f"站点地图一级目录：{sections}", flush=True)
                    continue
                soup = BeautifulSoup(response.text, "html.parser")
                print(f"地址：{response.url}；HTTP {response.status_code}；类型 {response.headers.get('content-type', '')}", flush=True)
                print(f"标题：{soup.title.get_text(' ', strip=True) if soup.title else '缺失'}", flush=True)
                print(f"主标题：{[node.get_text(' ', strip=True) for node in soup.select('h1')][:4]}", flush=True)
                for heading in soup.select("h1, h2")[:2]:
                    print(f"标题上层：{[(node.name, node.attrs) for node in list(heading.parents)[:4]]}", flush=True)
                print(f"正文匹配数：{len(soup.select(site.article_selector))}", flush=True)
                print(f"正文容器：{[str(node.attrs)[:300] for node in soup.select('main, article')][:6]}", flush=True)
                print(f"带内容类名：{sorted({str(value) for node in soup.select('[class]') for value in node.get('class', []) if any(term in str(value).lower() for term in ('content', 'article', 'doc', 'markdown'))})[:24]}", flush=True)
                from reflexlearn.learning.library.acquisition.sites.models import DirectoryLink
                from reflexlearn.learning.library.acquisition.sites.parsing import parse_page
                try:
                    snapshot = parse_page(site, DirectoryLink(href=str(response.url)), response)
                    print(f"解析成功：{snapshot.value.title}", flush=True)
                except ValueError as cause:
                    print(f"解析拒绝：{cause}", flush=True)
            elif args.action == "discover":
                async with SiteReader(site) as reader:
                    result = await discover(reader)
                output = Path("data/catalog/directories") / f"{site.key}.json"
                output.parent.mkdir(parents=True, exist_ok=True)
                output.write_text(result.model_dump_json(indent=2) + "\n", encoding="utf-8")
                print(f"{site.name}：候选 {len(result.links)}；目录完整 {result.complete}；{output}", flush=True)
                for note in result.notes:
                    print(note, flush=True)
            else:
                from reflexlearn.learning.library.acquisition.sites.sync.jobs import sync_cli
                try:
                    run = await sync_cli(site.key, publish=args.publish, retry_errors=args.retry_errors)
                    if run.state != "completed":
                        failed.append(site.key)
                except Exception:
                    logging.getLogger(__name__).exception("来源 %s 同步失败，继续其余来源", site.key)
                    failed.append(site.key)
    if failed:
        raise SystemExit(f"以下来源未完全完成：{'、'.join(failed)}；已完成记录保留，请查看作业报告")


if __name__ == "__main__":
    asyncio.run(main())
