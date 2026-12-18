import re
from typing import Literal
from urllib.parse import urlsplit


SourceKey = Literal[
    "internal", "bilibili", "icourse163", "imooc", "youtube", "other",
    "xiaolincoding", "liaoxuefeng", "aiinfraguide", "javaguide",
]
LanguagePreference = Literal["zh", "en", "any"]
SOURCE_NAMES: dict[SourceKey, str] = {
    "internal": "站内内容", "bilibili": "B 站", "icourse163": "中国大学 MOOC",
    "imooc": "慕课网", "youtube": "YouTube", "other": "其他网站",
    "xiaolincoding": "小林 coding", "liaoxuefeng": "廖雪峰",
    "aiinfraguide": "AIInfraGuide", "javaguide": "JavaGuide",
}
SOURCE_HOSTS: dict[str, SourceKey] = {
    "bilibili.com": "bilibili", "icourse163.org": "icourse163",
    "imooc.com": "imooc", "youtube.com": "youtube", "youtu.be": "youtube",
    "xiaolincoding.com": "xiaolincoding", "liaoxuefeng.com": "liaoxuefeng", "javaguide.cn": "javaguide",
}
SOURCE_PATHS: dict[tuple[str, str], SourceKey] = {
    ("caomaolufei.github.io", "/AIInfraGuide"): "aiinfraguide",
}


def source_for_link(href: str) -> SourceKey:
    parts = urlsplit(href)
    host = (parts.hostname or "").lower()
    if not host:
        return "internal"
    scoped = next((source for (domain, prefix), source in SOURCE_PATHS.items()
                   if host == domain and (parts.path == prefix or parts.path.startswith(prefix + "/"))), None)
    if scoped:
        return scoped
    return next((source for domain, source in SOURCE_HOSTS.items()
                 if host == domain or host.endswith("." + domain)), "other")


def language_code(language: str) -> str:
    value = language.strip().lower().replace("_", "-")
    if value in {"中文", "简体中文", "繁体中文", "汉语", "chinese"} or value == "zh" or value.startswith("zh-"):
        return "zh"
    if value in {"英文", "英语", "english"} or value == "en" or value.startswith("en-"):
        return "en"
    return ""


def course_identifier(href: str, course_id: str = "") -> str:
    if course_id:
        return course_id
    parts = urlsplit(href)
    if source_for_link(href) == "bilibili":
        match = re.search(r"/video/(BV[0-9A-Za-z]{10})(?:/|$)", parts.path)
        if match:
            return "bilibili:" + match.group(1)
    return href
