from urllib.parse import urlsplit


def validate_resource_link(href: str) -> str:
    parts = urlsplit(href.strip())
    if parts.scheme not in {"https", "http"} or not parts.hostname or parts.username or parts.password:
        raise ValueError("请填写有效的 HTTP 或 HTTPS 来源链接")
    if parts.hostname.startswith("search.") or any(
        segment in {"search", "results"} for segment in parts.path.lower().split("/")
    ):
        raise ValueError("请选择具体文章、视频或课程链接，不能保存搜索入口")
    return href.strip()
