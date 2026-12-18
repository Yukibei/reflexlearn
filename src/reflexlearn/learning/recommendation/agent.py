import asyncpg

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.resource_discovery import DiscoverResourceRequest

from .service import recommend_resources


async def recommendation_brief(
    pool: asyncpg.Pool, user: CurrentUser, goal_id: int, concept: str = "",
) -> str:
    result = await recommend_resources(pool, user, DiscoverResourceRequest(
        goal_id=goal_id, weak_points=[concept] if concept else [], limit=5,
        use_current_goal=not bool(concept),
    ), include_online=False)
    lines = ["以下为发布目录中的学习资源元信息与排序依据，不是原文知识证据。", result.context_note]
    for item in result.items:
        lines.append(f"- {item.title}｜形式：{item.type}｜平台：{item.source_key}｜语言：{item.language or '未核对'}"
                     f"｜站内入口：/resources/catalog/{item.catalog_id}｜{item.reason}")
        if item.course_title:
            lines.append(f"  课程：{item.course_title}；章节：{item.chapter_title or '整课入口，未定位具体章节'}")
        if item.access_note:
            lines.append(f"  访问说明：{item.access_note}")
    if not result.items:
        lines.append("未找到相关发布资源；不要编造资源标题、链接或原文。")
    if result.degraded:
        lines.append("检索限制：" + "、".join(result.degraded))
    return "\n".join(lines)
