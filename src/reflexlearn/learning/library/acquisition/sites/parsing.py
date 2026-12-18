import hashlib
import re
from datetime import date
from urllib.parse import unquote, urlsplit

import httpx
from bs4 import BeautifulSoup

from ...publishing.models import CatalogInput
from .models import DirectoryLink, PageSnapshot, SiteDefinition, SiteKey

COURSES: dict[SiteKey, dict[str, str]] = {
    "xiaolincoding": {
        "network": "图解计算机网络", "os": "图解操作系统", "mysql": "图解 MySQL", "redis": "图解 Redis",
        "backend_interview": "后端面试知识", "interview": "技术面试", "cs_learn": "计算机学习路线",
        "project": "项目实践", "openai": "AI 应用",
    },
    "liaoxuefeng": {
        "python": "Python 教程", "java": "Java 教程", "javascript": "JavaScript 教程", "git": "Git 教程",
        "sql": "SQL 教程", "summerframework": "手写 Spring", "jerrymouse": "手写 Tomcat",
        "blockchain": "区块链教程", "makefile": "Makefile 教程",
    },
    "aiinfraguide": {
        "prerequisites": "AI Infra 前置知识", "cuda": "CUDA 编程与算子优化", "distributed": "分布式训练",
        "inference": "推理优化", "interview": "AI Infra 面试", "guides": "AI Infra 学习路线",
    },
    "javaguide": {
        "java": "Java 教程", "database": "数据库", "cs-basics": "计算机基础", "system-design": "系统设计",
        "distributed-system": "分布式系统", "high-performance": "高性能", "high-availability": "高可用",
        "dev-tools": "开发工具", "tools": "开发工具", "algorithms": "算法与数据结构",
    },
}
KEYWORDS = ("Python", "Java", "MySQL", "Redis", "HTTP", "TCP", "JVM", "Git", "SQL",
            "PyTorch", "Transformer", "CUDA", "vLLM", "NCCL", "KV Cache", "RAG",
            "函数", "线程", "进程", "索引", "事务", "并发", "集合", "面向对象", "量化", "推理",
            "分布式", "显存", "内存", "数据结构", "算法", "缓存", "Spring", "异常")


class NonArticlePageError(ValueError):
    pass


def course_info(site: SiteDefinition, href: str) -> tuple[str, str, str]:
    parts = unquote(urlsplit(href).path).strip("/").split("/")
    index = 1 if site.key in {"liaoxuefeng", "aiinfraguide"} else 0
    slug = parts[index] if len(parts) > index else parts[0]
    title = COURSES[site.key].get(slug, slug.replace("-", " ").removesuffix(".html"))
    topic = "computer-science"
    if site.key == "liaoxuefeng" and slug == "python":
        topic = "python"
    elif site.key == "aiinfraguide":
        topic = "llm" if slug in {"inference", "interview"} else "deep-learning"
    return f"{site.key}:{slug}", title[:200], topic


def metadata_fingerprint(value: CatalogInput) -> str:
    digest = value.model_dump_json(exclude={"version_note", "expected_version", "chapter_count"})
    return hashlib.sha256(digest.encode()).hexdigest()


def parse_page(site: SiteDefinition, link: DirectoryLink, response: httpx.Response) -> PageSnapshot:
    if "text/html" not in response.headers.get("content-type", ""):
        raise ValueError("来源未返回教程 HTML 页面")
    soup = BeautifulSoup(response.text, "html.parser")
    page_title = soup.title.get_text(" ", strip=True) if soup.title else ""
    if not page_title:
        raise ValueError("来源没有返回页面标题，无法核对文章，可能为空响应或访问验证")
    if re.search(r"^(?:404\b|not found|page not found)|access denied|just a moment|登录验证", page_title, re.I):
        raise ValueError(f"来源返回错误或验证页面：{page_title[:120]}")
    article = soup.select_one(site.article_selector)
    if article is None:
        raise ValueError("未找到原站教程内容区域")
    heading = article.find("h1") or soup.select_one("h1")
    title = heading.get_text(" ", strip=True) if heading else re.split(r"\s+[|｜-]\s+", page_title)[0]
    title = re.sub(r"[#¶]\s*$", "", title).strip()
    if not title or len(title) > 200:
        raise ValueError("未取得有效的教程标题")
    for element in article.select("script, style, nav, aside, .toc, .table-of-contents"):
        element.decompose()
    text = article.get_text(" ", strip=True)
    if len(text) < 30:
        raise NonArticlePageError("页面正文过少，可能是空目录或尚未开放的章节")
    headings = [re.sub(r"[#¶]\s*$", "", tag.get_text(" ", strip=True)).strip()
                for tag in article.select("h2, h3")]
    headings = list(dict.fromkeys(value for value in headings if 2 < len(value) < 100))[:6]
    course_id, course_title, topic = course_info(site, link.href)
    if site.key == "aiinfraguide" and "pytorch" in link.href.lower():
        topic = "deep-learning"
    if site.key == "aiinfraguide" and "transformer" in link.href.lower():
        topic = "llm"
    breadcrumb = soup.select("[aria-label*='breadcrumb'] a, .breadcrumb a, .breadcrumbs a, .vp-breadcrumb a")
    path = [node.get_text(" ", strip=True) for node in breadcrumb]
    path = list(dict.fromkeys(value for value in (path or link.path) if value and value not in {"首页", "Home"}))
    if not path or path[-1] != title:
        path.append(title)
    path = path[-6:]
    summary = f"「{course_title}」中的《{title}》。"
    summary += "本页小节包括：" + "、".join(headings[:4]) + "。" if headings else "按原站教程目录阅读并实践本章内容。"
    summary += "正文和示例请到作者网站查看。"
    terms = " ".join([title, *headings])
    tags = [keyword for keyword in KEYWORDS if keyword.casefold() in terms.casefold()][:7]
    tags = list(dict.fromkeys([*tags, site.name]))[:8]
    unit_ids = ["python-functions"] if topic == "python" and "函数" in title else []
    if topic == "deep-learning" and "pytorch" in title.casefold() and "训练" in title:
        unit_ids = ["pytorch-training"]
    value = CatalogInput(
        type="blog", title=title, summary=summary[:1000], author=site.author, language="中文",
        href=link.href, tags=tags, topic_id=topic, level="进阶" if topic in {"deep-learning", "llm"} else "基础",
        course_id=course_id, course_title=course_title, chapter_title=title, unit_ids=unit_ids,
        access_note="在作者网站阅读；本站保存来源、章节目录与简介，不转载站外正文。",
        version_note=f"目录同步核对 {date.today()}；专题与难度为站内规则分类，不代表原作者评级。",
    )
    return PageSnapshot(
        value=value, path=path, position=link.position, fingerprint=metadata_fingerprint(value),
        etag=response.headers.get("etag", ""), last_modified=response.headers.get("last-modified", ""),
    )
