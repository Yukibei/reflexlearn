from urllib.parse import parse_qs, urlsplit

from reflexlearn.learning.resource_discovery import ResourceCandidate
from reflexlearn.learning.library.sources import course_identifier


def material_group(kind: str) -> str:
    return "video" if kind == "external_video" else "course" if kind == "oer" else "practice" if kind in {"quiz", "code"} else "reading"


def select_materials(items: list[ResourceCandidate], limit: int) -> list[ResourceCandidate]:
    ordered = sorted(items, key=lambda item: (-item.rank_score, item.resource_id))
    selected: list[ResourceCandidate] = []
    seen: set[str] = set()
    courses: dict[str, int] = {}

    def select(item: ResourceCandidate) -> None:
        course = course_identifier(item.href, item.course_id) or item.resource_id
        identity = item.href or item.resource_id
        if item.source_key == "bilibili":
            page = parse_qs(urlsplit(item.href).query).get("p", ["1"])[0]
            identity = f"{course_identifier(item.href)}:p{page}"
        grouped = item.type in {"external_video", "oer"}
        if len(selected) >= limit or identity in seen or (grouped and courses.get(course, 0) >= 2):
            return
        selected.append(item)
        seen.add(identity)
        if grouped:
            courses[course] = courses.get(course, 0) + 1

    for group in ("video", "reading", "practice", "course"):
        best = next((item for item in ordered if material_group(item.type) == group), None)
        if best:
            select(best)
    for item in ordered:
        select(item)
    return sorted(selected, key=lambda item: (-item.rank_score, item.resource_id))
