import hashlib
import re
from urllib.parse import unquote, urljoin, urlsplit, urlunsplit

from .models import SiteDefinition, SiteKey

SITES: dict[SiteKey, SiteDefinition] = {
    "xiaolincoding": SiteDefinition(
        key="xiaolincoding", name="小林 coding", author="小林 coding",
        origin="https://www.xiaolincoding.com", roots=("/", "/network/", "/os/", "/mysql/", "/redis/"),
        prefixes=("/network/", "/os/", "/mysql/", "/redis/", "/backend_interview/",
                  "/interview/", "/cs_learn/", "/project/", "/openai/"),
        article_selector=".theme-default-content, .vp-doc, main article",
    ),
    "liaoxuefeng": SiteDefinition(
        key="liaoxuefeng", name="廖雪峰", author="廖雪峰", origin="https://liaoxuefeng.com",
        roots=("/",), prefixes=("/books/",),
        article_selector="#gsi-chapter-content",
    ),
    "aiinfraguide": SiteDefinition(
        key="aiinfraguide", name="AIInfraGuide", author="AIInfraGuide",
        origin="https://caomaolufei.github.io", roots=("/AIInfraGuide/",),
        prefixes=("/AIInfraGuide/",),
        excluded=("/AIInfraGuide/about", "/AIInfraGuide/blog", "/AIInfraGuide/tags"),
        article_selector="article, .VPDoc .vp-doc, .vp-doc, main",
    ),
    "javaguide": SiteDefinition(
        key="javaguide", name="JavaGuide", author="JavaGuide", origin="https://javaguide.cn",
        roots=("/home.html",), prefixes=("/",),
        excluded=("/about", "/assets/", "/pdf/", "/contact", "/home.html", "/index.html"),
        excluded_pages=("/timeline/", "/article/"),
        article_selector="#markdown-content",
    ),
}


def site_url(site: SiteDefinition, href: str, base: str = "") -> str:
    parts = urlsplit(urljoin(base or site.origin + "/", href))
    domain = urlsplit(site.origin).hostname
    if parts.scheme not in {"https", "http"} or (parts.hostname or "").removeprefix("www.") != (domain or "").removeprefix("www."):
        return ""
    path = re.sub(r"/+", "/", unquote(parts.path)) or "/"
    if any(segment in {".", ".."} for segment in path.split("/")):
        return ""
    return urlunsplit(("https", urlsplit(site.origin).netloc, path, "", ""))


def is_article(site: SiteDefinition, href: str) -> bool:
    path = urlsplit(href).path
    return bool(href and any(path.startswith(prefix) for prefix in site.prefixes)
                and not any(path.startswith(prefix) for prefix in site.excluded)
                and path.rstrip("/") not in {page.rstrip("/") for page in site.excluded_pages}
                and not re.search(r"\.(?:xml|gz|json|png|jpe?g|svg|webp|pdf|zip|js|css|mp4)$", path, re.I)
                and not any(part in {"assets", "tags", "categories", "login", "search"} for part in path.split("/")))


def identity(site: SiteDefinition, href: str) -> str:
    return site_url(site, href).removesuffix("index.html").rstrip("/") if href else ""


def item_id(site: SiteDefinition, href: str) -> str:
    return "catalog-site-" + site.key + "-" + hashlib.sha256(identity(site, href).encode()).hexdigest()[:24]
