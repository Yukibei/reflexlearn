from __future__ import annotations

import asyncpg

from .models import LibraryEntry
from .publishing.repository import published_detail
from .curriculum.advanced import ADVANCED
from .curriculum.builders import internal
from .curriculum.foundations import FOUNDATIONS
from .curriculum.units import UNITS


INTERNAL = tuple(
    internal(
        f"{role}-{unit.unit_id}",
        f"{'知识卡' if role == 'guide' else '练习'}｜{unit.title}",
        "doc" if role == "guide" else "quiz",
        unit.topic_id, unit.summary if role == "guide" else unit.evidence,
        [unit.title, "原创导学" if role == "guide" else "动手练习"], unit.level,
    )
    for unit in UNITS for role in ("guide", "practice")
)

CATALOG: tuple[LibraryEntry, ...] = (*INTERNAL, *FOUNDATIONS, *ADVANCED)


async def find_catalog(pool: asyncpg.Pool, tenant_id: str, resource_id: str) -> LibraryEntry | None:
    result = await published_detail(pool, tenant_id, resource_id)
    return result[0] if result else None


def matching_catalog(query: str, catalog: list[LibraryEntry]) -> list[LibraryEntry]:
    text = query.strip().lower()
    if not text:
        return [item.model_copy(deep=True) for item in catalog]
    return [item.model_copy(deep=True) for item in catalog
            if any(tag.lower() in text or text in tag.lower() for tag in item.tags)
            or text in f"{item.title} {item.author} {item.summary}".lower()]
