from __future__ import annotations

import asyncpg

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.today import build_today_summary
from reflexlearn.learning.today.repository import load_today_data
from reflexlearn.learning.dossier.repository import agent_context, load_dossier

from .models import ToolName, ToolResult, TutorContext
from .persistence import load_memories


async def load_context(pool: asyncpg.Pool, user: CurrentUser) -> TutorContext:
    today = build_today_summary(await load_today_data(pool, user))
    goal_id = today.overview.selected_space_id
    memories = await load_memories(pool, user, int(goal_id) if goal_id else None)
    if today.overview.state == "no_goal":
        opening = "先聊聊你想学什么、准备用在哪里；我会和你一起把目标理清楚。"
    elif today.overview.state == "no_path":
        opening = f"当前目标是“{today.current_goal}”。我们可以先核对基础，再讨论如何安排学习路线。"
    elif today.overview.state == "completed":
        opening = "这条路线的节点均已标记完成。可以用一次简短抽查检验理解，再决定下一步。"
    else:
        node = today.overview.current_node
        opening = f"接下来可以学习“{node.title if node else today.current_goal}”。你可以继续学习，或先用一道题热身。"
    confirmed = agent_context(await load_dossier(pool, user, int(goal_id)), memories) if goal_id else ""
    return TutorContext(today=today, memories=memories, opening=opening, confirmed_profile=confirmed)


def read_tool(name: ToolName, context: TutorContext) -> ToolResult:
    today = context.today
    if name == "current_learning":
        node = today.overview.current_node
        summary = (
            f"当前目标：{today.current_goal or '尚未设置'}\n"
            f"当前节点：{node.title if node else '无待学节点'}\n"
            f"节点目标：{today.main_task.reason}\n"
            f"路线完成：{today.overview.done_count}/{today.overview.node_count}；"
            "这是执行记录，不表示知识掌握程度。\n"
            + context.confirmed_profile
        )
    elif name == "goal_resources":
        summary = "\n".join(
            f"- {item.title}｜{item.source_label}｜站内入口：{item.href}"
            for item in today.resources
        ) or "当前目标尚无已关联资料；需要检索时明确告诉用户，不编造链接。"
    elif name == "confirmed_memories":
        summary = "\n".join(
            f"- {item.content}（范围：{item.scope}；依据：{item.evidence}；用户已确认）"
            for item in context.memories if item.status == "confirmed"
        ) or "暂无用户确认的长期记忆。不要把历史画像或模型推测当成已确认事实。"
    elif name == "account_reviews":
        summary = "账户范围错题预览，尚不能认定属于当前主线：\n" + (
            "\n".join(f"- {item.topic}：{item.reason}" for item in today.review_queue)
            or "暂无待复盘错题。"
        )
    else:
        raise ValueError("推荐资源需要异步读取，不能从静态上下文推造")
    return ToolResult(name=name, summary=summary)
