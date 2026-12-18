from __future__ import annotations

from urllib.parse import parse_qs, urlsplit

import asyncpg

from reflexlearn.learning.path_ops import _owned_path_id
from .models import MaterialInput, MaterialMetadata, MaterialSaved


def material_metadata(value: MaterialInput) -> MaterialMetadata:
    external = value.type in {"external_video", "reading", "official_doc"}
    host = urlsplit(value.href).hostname or ""
    embed = ""
    # 只从已知视频条目生成官方播放器地址，不接受任意嵌入地址。
    if value.type == "external_video" and host in {"www.bilibili.com", "bilibili.com"}:
        parts = urlsplit(value.href)
        segments = parts.path.strip("/").split("/")
        if len(segments) == 2 and segments[0] == "video" and segments[1].startswith("BV"):
            bvid = segments[1]
            if bvid.isalnum():
                page = parse_qs(parts.query).get("p", ["1"])[0]
                page = page if page.isdigit() else "1"
                embed = f"https://player.bilibili.com/player.html?bvid={bvid}&page={page}"
    return MaterialMetadata(
        title=value.title, provider=host if external else "本站",
        source_label="用户添加外部资料（未审核）" if external else "用户整理的站内内容",
        href=value.href if external else "", embed_url=embed,
        estimated_minutes=value.estimated_minutes,
        source_policy="embed_or_redirect_only" if external else "user_provided",
        usage_mode="embed" if embed else "redirect" if external else "personal",
    )


async def save_material(
    pool: asyncpg.Pool, item_id: int, value: MaterialInput, *, user_id: str, tenant_id: str,
) -> MaterialSaved:
    async with pool.acquire(timeout=5) as conn:
        async with conn.transaction():
            await _owned_path_id(conn, item_id, user_id=user_id, tenant_id=tenant_id)
            node = await conn.fetchrow(
                "SELECT pi.concept, lp.goal_id FROM path_items pi "
                "JOIN learning_paths lp ON lp.id=pi.path_id WHERE pi.id=$1 FOR UPDATE OF pi",
                item_id,
            )
            resource_id = value.resource_id
            if resource_id:
                owned = await conn.fetchval(
                    "SELECT id FROM resources WHERE id::text=$1 AND user_id=$2 AND tenant_id=$3",
                    resource_id, user_id, tenant_id,
                )
                if not owned:
                    raise PermissionError("该资料不属于当前账户")
            else:
                metadata = material_metadata(value)
                # 相同链接在同一目标复用；事务内锁定节点，避免重复提交重复创建。
                resource_id = await conn.fetchval(
                    "SELECT id::text FROM resources WHERE goal_id=$1 AND user_id=$2 "
                    "AND tenant_id=$3 AND ((meta->>'href'=$4 AND $4<>'' AND type=$7) OR "
                    "($4='' AND meta->>'origin'='node_material' AND content=$5 AND meta->>'title'=$6 AND type=$7)) LIMIT 1",
                    node['goal_id'], user_id, tenant_id, metadata.href, value.content, value.title, value.type,
                )
                if not resource_id:
                    resource_id = await conn.fetchval(
                        "INSERT INTO resources(goal_id,user_id,tenant_id,visibility,type,concept,content,meta) "
                        "VALUES($1,$2,$3,'private',$4,$5,$6,$7::jsonb) RETURNING id::text",
                        node['goal_id'], user_id, tenant_id, value.type, node['concept'],
                        value.content, metadata.model_dump_json(),
                    )
            await conn.execute(
                "INSERT INTO path_item_materials(item_id,resource_id) VALUES($1,$2) "
                "ON CONFLICT DO NOTHING", item_id, int(resource_id),
            )
    return MaterialSaved(resource_id=resource_id, item_id=item_id)
