from __future__ import annotations

import asyncpg

from reflexlearn.learning.space_models import (
    SpaceDetail, SpaceList, SpacePathResource, SpacePathStep, SpaceResource, SpaceSummary,
)

from . import queries
from reflexlearn.learning.nodes.models import NodeFeedback


async def list_goal_summaries(
    pool: asyncpg.Pool, user_id: str, tenant_id: str,
) -> SpaceList:
    async with pool.acquire(timeout=5) as conn:
        rows = await conn.fetch(queries.GOAL_LIST, user_id, tenant_id, timeout=8)
    return SpaceList(items=[
        SpaceSummary(
            space_id=row['space_id'], title=row['title'], status=row['status'],
            is_current=row['is_current'],
            node_count=row['node_count'], done_count=row['done_count'],
            current_node=row['current_node'], concepts=row['concepts'],
            resource_count=row['resource_count'],
        ) for row in rows
    ])


async def read_goal_detail(pool: asyncpg.Pool, space_id: str) -> SpaceDetail | None:
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction(isolation='repeatable_read', readonly=True):
            goal = await conn.fetchrow(queries.GOAL_DETAIL, space_id, timeout=8)
            if goal is None:
                return None
            goal_id = int(goal['space_id'])
            path = await conn.fetchrow(
                queries.LATEST_PATH, goal_id, goal['user_id'], goal['tenant_id'], timeout=8,
            )
            node_rows = await conn.fetch(queries.PATH_ITEMS, path['id'], timeout=8) if path else []
            resource_rows = await conn.fetch(
                queries.GOAL_RESOURCES, goal_id, goal['user_id'], goal['tenant_id'],
                path['id'] if path else None, timeout=8,
            )
            path_resource_rows = await conn.fetch(
                queries.PATH_ITEM_RESOURCES, goal_id, goal['user_id'], goal['tenant_id'],
                path['id'], timeout=8,
            ) if path else []

    resources_by_item: dict[int, list[SpacePathResource]] = {}
    for row in path_resource_rows:
        resources_by_item.setdefault(int(row['item_id']), []).append(
            SpacePathResource(
                resource_id=row['resource_id'], type=row['type'], title=row['title'],
                concept=row['concept'], has_content=row['has_content'],
                provider=row['provider'], source_label=row['source_label'],
                href=row['href'], embed_url=row['embed_url'],
                estimated_minutes=row['estimated_minutes'], study_status=row['study_status'],
            )
        )
    steps = [SpacePathStep(
        item_id=row['item_id'], sequence=row['sequence'], task_ref=row['task_ref'],
        resource_type=row['resource_type'], concept=row['concept'],
        objective=row['objective'], rationale=row['rationale'],
        difficulty=row['difficulty'], mastery_status=row['mastery_status'],
        resources=resources_by_item.get(int(row['item_id']), []), knowledge_points=row['knowledge_points'],
        learning_feedback=NodeFeedback.model_validate_json(row['learning_feedback'])
        if row['learning_feedback'] else None,
    ) for row in node_rows]
    return SpaceDetail(
        space_id=goal['space_id'], user_id=goal['user_id'], tenant_id=goal['tenant_id'],
        title=goal['title'], course=goal['course'], status=goal['status'],
        progress=round(sum(step.mastery_status == 'done' for step in steps) / len(steps), 4)
        if steps else 0.0,
        path_summary=path['summary'] if path else '',
        path_strategy=path['strategy'] if path else '', steps=steps,
        resource_count=resource_rows[0]['total'] if resource_rows else 0,
        resources=[SpaceResource(
            resource_id=row['resource_id'], type=row['type'], title=row['title'],
            concept=row['concept'], has_content=row['has_content'],
            provider=row['provider'], source_label=row['source_label'],
            href=row['href'], embed_url=row['embed_url'],
            estimated_minutes=row['estimated_minutes'], study_status=row['study_status'],
        ) for row in resource_rows],
    )
