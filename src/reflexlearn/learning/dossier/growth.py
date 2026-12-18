from __future__ import annotations

from datetime import date, datetime, timedelta

import asyncpg
from pydantic import BaseModel, Field

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.today.repository import load_today_data

from .models import Dossier


class RatingPoint(BaseModel):
    version: int
    recorded_at: datetime
    level: float | None = None


class ActivityDay(BaseModel):
    day: date
    attempts: int = 0


class CollectionDay(BaseModel):
    day: date
    total: int = 0


class ResourceKind(BaseModel):
    kind: str
    count: int


class GrowthEvent(BaseModel):
    event_id: str
    kind: str
    title: str
    detail: str = ""
    recorded_at: datetime
    href: str


class GrowthWorkspace(BaseModel):
    goal: str = ""
    goal_id: str = ""
    points: list[RatingPoint] = Field(default_factory=list)
    compared_concepts: list[str] = Field(default_factory=list)
    activity: list[ActivityDay] = Field(default_factory=list)
    collection: list[CollectionDay] = Field(default_factory=list)
    resource_kinds: list[ResourceKind] = Field(default_factory=list)
    events: list[GrowthEvent] = Field(default_factory=list)
    resource_count: int = 0
    studied_count: int = 0
    note_count: int = 0


async def load_growth(pool: asyncpg.Pool, user: CurrentUser) -> GrowthWorkspace:
    today = await load_today_data(pool, user)
    result = GrowthWorkspace(goal=today.goals[0].title if today.goals else "", goal_id=today.selected_space_id)
    result.goal = next((goal.title for goal in today.goals if goal.space_id == result.goal_id), "")
    if result.goal_id:
        rows = await pool.fetch(
            """SELECT payload::text,created_at,version FROM learner_dossier_versions
               WHERE tenant_id=$1 AND user_id=$2 AND goal_id=$3
               ORDER BY version DESC LIMIT 30""",
            user.tenant_id, user.user_id, int(result.goal_id),
        )
        versions = [Dossier.model_validate_json(row["payload"]) for row in reversed(rows)]
        common = set.intersection(*[
            {axis.concept for axis in dossier.knowledge if axis.level is not None} for dossier in versions
        ]) if versions else set()
        result.compared_concepts = sorted(common)
        for row, dossier in zip(reversed(rows), versions):
            levels = [axis.level for axis in dossier.knowledge if axis.concept in common and axis.level is not None]
            result.points.append(RatingPoint(
                version=row["version"], recorded_at=row["created_at"],
                level=sum(levels) / len(levels) if len(levels) >= 3 else None,
            ))
    rows = await pool.fetch(
        """SELECT (to_timestamp(CASE
                     WHEN jsonb_typeof(a->'created_at')='number'
                     THEN CASE WHEN (a->>'created_at')::numeric BETWEEN 0 AND 32503680000
                               THEN (a->>'created_at')::double precision END END)
                   AT TIME ZONE 'Asia/Shanghai')::date AS day,COUNT(*) AS n
           FROM mistakes m CROSS JOIN LATERAL jsonb_array_elements(
             CASE WHEN jsonb_typeof(m.analysis->'attempts')='array'
                  THEN m.analysis->'attempts' ELSE '[]'::jsonb END) a
           WHERE m.user_id=$1 AND m.tenant_id=$2
             AND CASE WHEN jsonb_typeof(a->'created_at')='number'
                      THEN (a->>'created_at')::numeric END BETWEEN 0 AND 32503680000
           GROUP BY day""",
        user.user_id, user.tenant_id,
    )
    counts: dict[date, int] = {row["day"]: row["n"] for row in rows}
    end: date = await pool.fetchval("SELECT (NOW() AT TIME ZONE 'Asia/Shanghai')::date")
    result.activity = [
        ActivityDay(day=end - timedelta(days=offset), attempts=counts.get(end - timedelta(days=offset), 0))
        for offset in reversed(range(14))
    ]
    await load_collection(pool, user, result, end)
    return result


async def load_collection(
    pool: asyncpg.Pool, user: CurrentUser, result: GrowthWorkspace, end: date,
) -> None:
    rows = await pool.fetch(
        """SELECT (created_at AT TIME ZONE 'Asia/Shanghai')::date AS day,
                  type AS kind, COUNT(*) AS n,
                  COUNT(*) FILTER (WHERE study_status IN ('done','reviewed')) AS studied,
                  COUNT(*) FILTER (WHERE LENGTH(TRIM(COALESCE(meta->>'learning_note','')))>0) AS notes
           FROM resources WHERE user_id=$1 AND tenant_id=$2 GROUP BY day,type""",
        user.user_id, user.tenant_id,
    )
    kinds: dict[str, int] = {}
    counts: dict[date, int] = {}
    for row in rows:
        kind = row["kind"] or "other"
        kinds[kind] = kinds.get(kind, 0) + row["n"]
        counts[row["day"]] = counts.get(row["day"], 0) + row["n"]
        result.resource_count += row["n"]
        result.studied_count += row["studied"]
        result.note_count += row["notes"]
    result.resource_kinds = [
        ResourceKind(kind=kind, count=count)
        for kind, count in sorted(kinds.items(), key=lambda item: -item[1])
    ]
    start = end - timedelta(days=29)
    total = sum(count for day, count in counts.items() if day < start)
    for offset in range(30):
        day = start + timedelta(days=offset)
        total += counts.get(day, 0)
        result.collection.append(CollectionDay(day=day, total=total))
    events = await pool.fetch(
        """SELECT * FROM (
             SELECT 'goal:'||id AS event_id, 'goal' AS kind, goal_text AS title,
                    '建立学习目标' AS detail, created_at AS recorded_at,
                    '/spaces/'||id AS href
             FROM learning_goals WHERE user_id=$1 AND tenant_id=$2
             UNION ALL
             SELECT 'resource:'||id, 'resource', COALESCE(NULLIF(meta->>'title',''),NULLIF(concept,''),type),
                    '保存资料 · '||COALESCE(concept,''), created_at, '/resources/'||id
             FROM resources WHERE user_id=$1 AND tenant_id=$2
             UNION ALL
             SELECT 'node:'||pi.id, 'node', COALESCE(NULLIF(pi.concept,''),pi.objective),
                    pi.learning_feedback->>'note',
                    (pi.learning_feedback->>'recorded_at')::timestamptz,
                    '/spaces/'||p.goal_id
             FROM path_items pi JOIN learning_paths p ON p.id=pi.path_id
             WHERE p.user_id=$1 AND p.tenant_id=$2
               AND pi.mastery_status='done' AND pi.learning_feedback->>'recorded_at' IS NOT NULL
             UNION ALL
             SELECT 'profile:'||goal_id||':'||version, 'profile',
                    '确认学习画像 v'||version, '更新知识依据与学习安排', created_at,
                    '/profile'
             FROM learner_dossier_versions WHERE user_id=$1 AND tenant_id=$2
           ) events ORDER BY recorded_at DESC,event_id DESC LIMIT 30""",
        user.user_id, user.tenant_id,
    )
    result.events = [GrowthEvent(**dict(row)) for row in events]
