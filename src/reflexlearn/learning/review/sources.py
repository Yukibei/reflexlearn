from __future__ import annotations

import asyncpg

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.library.catalog import find_catalog
from reflexlearn.learning.path_ops import _owned_path_id
from .models import MistakeCreate, MistakeOrigin


async def resolve_origin(pool: asyncpg.Pool, user: CurrentUser, value: MistakeCreate) -> MistakeOrigin:
    origin = MistakeOrigin()
    if value.source_resource_id and value.source_catalog_id:
        raise ValueError("请选择一份来源资料")
    if value.source_catalog_id:
        entry = await find_catalog(pool, user.tenant_id, value.source_catalog_id)
        if entry is None:
            raise ValueError("来源资料已不存在，请重新选择")
        origin.catalog_id = entry.resource_id
        origin.resource_title = entry.title
    async with pool.acquire(timeout=5) as conn:
        if value.source_resource_id:
            resource = await conn.fetchrow(
                "SELECT COALESCE(meta->>'title',type) AS title FROM resources "
                "WHERE id::text=$1 AND tenant_id=$3 AND "
                "(user_id=$2 OR visibility='public')",
                value.source_resource_id, user.user_id, user.tenant_id,
            )
            if resource is None:
                raise ValueError("来源资料不可访问，请重新选择")
            origin.resource_title = resource['title']
        if value.source_item_id:
            await _owned_path_id(conn, value.source_item_id, user_id=user.user_id, tenant_id=user.tenant_id)
            node = await conn.fetchrow(
                "SELECT lp.goal_id::text AS goal_id, COALESCE(NULLIF(pi.concept,''),pi.objective,'学习节点') AS title "
                "FROM path_items pi JOIN learning_paths lp ON lp.id=pi.path_id WHERE pi.id=$1",
                value.source_item_id,
            )
            origin.item_id = value.source_item_id
            origin.goal_id = node['goal_id'] or ""
            origin.node_title = node['title']
    return origin
