from __future__ import annotations

from datetime import datetime, timezone

import asyncpg

from .models import NodeFeedback
from reflexlearn.learning.path_resources import NODE_RESOURCE_LINKS


async def record_feedback(
    conn: asyncpg.Connection, item_id: int, status: str, note: str, resource_ids: list[str],
) -> None:
    if status != "done":
        await conn.execute("UPDATE path_items SET learning_feedback=NULL WHERE id=$1", item_id)
        return
    if len(note.strip()) < 5:
        raise ValueError("请用至少5个字记录本节点的学习收获或完成情况")
    rows = await conn.fetch(
        f"SELECT resource_id::text FROM ({NODE_RESOURCE_LINKS}) links WHERE item_id=$1", item_id,
    )
    allowed = {row['resource_id'] for row in rows}
    if not set(resource_ids) <= allowed:
        raise ValueError("完成反馈包含未关联到本节点的资料")
    feedback = NodeFeedback(
        note=note.strip(), resource_ids=list(dict.fromkeys(resource_ids)),
        recorded_at=datetime.now(timezone.utc),
    )
    await conn.execute(
        "UPDATE path_items SET learning_feedback=$2::jsonb WHERE id=$1",
        item_id, feedback.model_dump_json(),
    )
    if resource_ids:
        await conn.execute(
            "UPDATE resources SET study_status='done', status_updated_at=NOW() "
            "WHERE id::text=ANY($1::text[]) AND COALESCE(study_status,'unread')<>'reviewed'",
            feedback.resource_ids,
        )
