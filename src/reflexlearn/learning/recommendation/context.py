import asyncpg
from fastapi import HTTPException

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.coaching.persistence import load_memories
from reflexlearn.learning.dossier.repository import load_dossier
from reflexlearn.learning.library.models import LibraryEntry

from .models import CatalogDocument, LearningSignal, RecommendationContext


async def catalog_documents(pool: asyncpg.Pool, tenant_id: str) -> list[CatalogDocument]:
    rows = await pool.fetch(
        "SELECT metadata::text,version,content,unit_ids FROM available_library_catalog "
        "WHERE tenant_id=$1 AND state='published' ORDER BY resource_id", tenant_id,
    )
    return [CatalogDocument(
        resource=LibraryEntry.model_validate_json(row["metadata"]), version=row["version"],
        content=row["content"], unit_ids=row["unit_ids"],
    ) for row in rows]


async def recommendation_context(
    pool: asyncpg.Pool, user: CurrentUser, goal: str, weak_points: list[str],
    goal_id: int | None = None, item_id: int | None = None, use_current_goal: bool = False,
) -> RecommendationContext:
    concept = ""
    knowledge_points: list[str] = []
    if item_id is not None:
        node = await pool.fetchrow(
            "SELECT p.goal_id,pi.concept,pi.knowledge_points FROM path_items pi JOIN learning_paths p ON p.id=pi.path_id "
            "WHERE pi.id=$1 AND p.user_id=$2 AND p.tenant_id=$3", item_id, user.user_id, user.tenant_id,
        )
        if not node or (goal_id is not None and node["goal_id"] != goal_id):
            raise HTTPException(404, "学习节点不存在或不属于该目标")
        goal_id, concept = node["goal_id"], node["concept"] or ""
        knowledge_points = node["knowledge_points"] or []
    if goal_id is None and use_current_goal:
        goal_id = await pool.fetchval(
            "SELECT g.id FROM learning_goals g JOIN users u ON u.id=g.user_id AND u.tenant_id=g.tenant_id "
            "WHERE g.user_id=$1 AND g.tenant_id=$2 AND COALESCE(g.status,'active')='active' "
            "ORDER BY (g.id=u.today_goal_id) DESC NULLS LAST,g.created_at DESC,g.id DESC LIMIT 1",
            user.user_id, user.tenant_id,
        )
    if goal_id is not None and use_current_goal and not concept:
        current_node = await pool.fetchrow(
            "SELECT concept,knowledge_points FROM path_items WHERE path_id=(SELECT id FROM learning_paths "
            "WHERE goal_id=$1 AND user_id=$2 AND tenant_id=$3 ORDER BY created_at DESC,id DESC LIMIT 1) "
            "AND COALESCE(mastery_status,'not_started')<>'done' ORDER BY sequence,id LIMIT 1",
            goal_id, user.user_id, user.tenant_id,
        )
        if current_node:
            concept = current_node["concept"] or ""
            knowledge_points = current_node["knowledge_points"] or []
    result = RecommendationContext(goal_id=goal_id, goal=goal, concept=concept,
                                   knowledge_points=knowledge_points, weak_points=weak_points)
    if goal_id is not None:
        dossier = await load_dossier(pool, user, goal_id)
        result.goal = dossier.goal
        result.dossier = dossier if dossier.version > 0 else None
        memories = await load_memories(pool, user, goal_id)
        result.confirmed_difficulties = [
            item.content for item in memories
            if item.status == "confirmed" and item.kind == "difficulty" and item.goal_id == goal_id
        ][:4]
    rows = await pool.fetch(
        "SELECT COALESCE(meta->>'catalog_id','') AS catalog_id,COALESCE(meta->>'href','') AS href, "
        "COALESCE(study_status,'unread') AS state FROM resources WHERE user_id=$1 AND tenant_id=$2",
        user.user_id, user.tenant_id,
    )
    result.signals = [LearningSignal(catalog_id=row["catalog_id"], href=row["href"], state=row["state"]) for row in rows]
    return result
