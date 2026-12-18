from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from typing import Literal, cast

from typing_extensions import TypedDict

import asyncpg
from langgraph.graph import END, START, StateGraph

from reflexlearn.common.auth import CurrentUser
from reflexlearn.llm_gateway.gateway import LLMGateway
from reflexlearn.safety import SafetyGateway

from .context import read_tool
from .models import (
    AnswerEvent, DoneEvent, ErrorEvent, ModelReply, SkillName, SkillSelection,
    StoredTurn, ToolName, ToolResult, TutorContext, TutorModel, TutorRequest, TutorStep,
)
from .persistence import save_turn
from .skills import SKILLS, SYSTEM, TOOLS

logger = logging.getLogger(__name__)


class Message(TypedDict):
    role: Literal["system", "user", "assistant"]
    content: str


class CoachingState(TypedDict):
    selection: SkillSelection
    tools: list[ToolResult]
    reply: ModelReply | None
    degraded: bool
    saved: bool


class CoachingUpdate(TypedDict, total=False):
    selection: SkillSelection
    tools: list[ToolResult]
    reply: ModelReply | None
    degraded: bool
    saved: bool


class AgentEvent(TutorModel):
    event: Literal["agent_step", "assistant_message", "error", "done"]
    payload: TutorStep | AnswerEvent | ErrorEvent | DoneEvent


def history_messages(history: list[StoredTurn]) -> list[Message]:
    messages: list[Message] = []
    budget = 16000
    for turn in reversed(history):
        cost = len(turn.user_message) + len(turn.assistant_message)
        if cost > budget:
            break
        messages[0:0] = [
            Message(role="user", content=turn.user_message),
            Message(role="assistant", content=turn.assistant_message),
        ]
        budget -= cost
    return messages


def required_tools(skill: SkillName) -> list[ToolName]:
    tools: list[ToolName] = ["current_learning", "confirmed_memories"]
    if skill in ("coach", "explain"):
        tools.extend(["goal_resources", "recommended_resources"])
    if skill == "review":
        tools.append("account_reviews")
    return tools


async def run_coaching(
    request: TutorRequest, context: TutorContext, history: list[StoredTurn],
    user: CurrentUser, pool: asyncpg.Pool, gateway: LLMGateway,
) -> AsyncIterator[AgentEvent]:
    previous = history[-1].skill if history else "coach"

    async def select(_: CoachingState) -> CoachingUpdate:
        if request.skill != "auto":
            return CoachingUpdate(selection=SkillSelection(
                skill=request.skill, tools=required_tools(request.skill),
            ))
        try:
            response = await gateway.complete(
                [Message(role="system", content=(
                    "选择本轮带学技能与必要的只读工具。用户只是作答或说继续时沿用上一轮技能；"
                    "明确转移话题时切换。只输出JSON：{\"skill\":\"技能名\",\"tools\":[\"工具名\"]}。\n"
                    + str(SKILLS) + "\n工具目录：" + str(TOOLS)
                )), *history_messages(history[-2:]), Message(
                    role="user", content=f"上一轮技能：{previous}\n本轮输入：{request.message}",
                )], task_type="judgment", schema=SkillSelection, temperature=0,
            )
            selection = SkillSelection.model_validate_json(response.text)
            selection.tools = list(dict.fromkeys(required_tools(selection.skill) + selection.tools))
            return CoachingUpdate(selection=selection)
        except Exception:
            logger.warning("导师技能路由失败，沿用当前会话技能", exc_info=True)
            return CoachingUpdate(
                selection=SkillSelection(skill=previous, tools=required_tools(previous)), degraded=True,
            )

    async def tools(state: CoachingState) -> CoachingUpdate:
        from reflexlearn.learning.recommendation.agent import recommendation_brief

        results: list[ToolResult] = []
        goal_id = context.today.overview.selected_space_id
        for name in state["selection"].tools:
            if name != "recommended_resources":
                results.append(read_tool(name, context))
                continue
            try:
                summary = await recommendation_brief(pool, user, int(goal_id)) if goal_id else "尚未选择目标，请先明确学习目标。"
            except Exception:
                logger.warning("导师推荐资料读取失败", exc_info=True)
                summary = "推荐资料暂时无法读取；不要编造候选或来源。"
            results.append(ToolResult(name=name, summary=summary))
        return CoachingUpdate(tools=results)

    async def answer(state: CoachingState) -> CoachingUpdate:
        try:
            tool_context = "\n\n".join(item.model_dump_json() for item in state["tools"])
            response = await gateway.complete(
                [Message(role="system", content=SYSTEM + "\n本轮技能：" + SKILLS[state["selection"].skill]),
                 *history_messages(history), Message(
                     role="user", content=f"只读工具数据：\n{tool_context}\n\n本轮用户原话：\n{request.message}",
                 )], task_type="tutoring", schema=ModelReply, temperature=0.3,
            )
            reply = ModelReply.model_validate_json(response.text)
            safety = SafetyGateway()
            reply.answer = safety.check_output(reply.answer).redacted_text
            reply.memories = [
                item for item in reply.memories
                if item.evidence in request.message
                and (item.scope == "account" or request.goal_id)
                and (item.scope == "goal" or item.kind == "preference")
                and safety.check_output(item.content).redacted_text == item.content
            ]
            return CoachingUpdate(reply=reply)
        except Exception:
            logger.warning("导师回答失败；不写入占位对话或记忆", exc_info=True)
            return CoachingUpdate(reply=None, degraded=True)

    async def persist(state: CoachingState) -> CoachingUpdate:
        reply = state["reply"]
        if reply is None:
            return CoachingUpdate(saved=False)
        try:
            await save_turn(
                pool, user, request.session_id, request.goal_id,
                request.message, reply, state["selection"].skill,
            )
            return CoachingUpdate(saved=True)
        except Exception:
            logger.exception("导师对话与待确认记忆保存失败")
            return CoachingUpdate(saved=False)

    builder = StateGraph(CoachingState)
    builder.add_node("select_skill", select)
    builder.add_node("read_tools", tools)
    builder.add_node("answer", answer)
    builder.add_node("save_turn", persist)
    builder.add_edge(START, "select_skill")
    builder.add_edge("select_skill", "read_tools")
    builder.add_edge("read_tools", "answer")
    builder.add_conditional_edges("answer", lambda state: "save_turn" if state["reply"] else END)
    builder.add_edge("save_turn", END)
    graph = builder.compile()
    state = CoachingState(
        selection=SkillSelection(skill=previous), tools=[], reply=None, degraded=False, saved=False,
    )
    async for raw_update in graph.astream(state, stream_mode="updates"):
        for node, update in raw_update.items():
            state.update(cast(CoachingUpdate, update))
            if node == "select_skill":
                detail = "本轮技能：" + SKILLS[state["selection"].skill].split("：")[0]
            elif node == "read_tools":
                detail = "已读取：" + "、".join(TOOLS[item.name] for item in state["tools"])
            elif node == "answer":
                if state["reply"]:
                    yield AgentEvent(event="assistant_message", payload=AnswerEvent(content=state["reply"].answer))
                continue
            else:
                detail = "对话已保存；新线索需要你确认后才成为长期记忆" if state["saved"] else "对话与记忆未保存"
            yield AgentEvent(event="agent_step", payload=TutorStep(step=node, detail=detail))
    if state["reply"] is None:
        yield AgentEvent(event="error", payload=ErrorEvent(error="导师暂时未能完成回答，请稍后重试。本轮没有写入学习记忆。"))
    elif not state["saved"]:
        yield AgentEvent(event="error", payload=ErrorEvent(error="回答已生成，但对话和记忆未能保存。请稍后重试。"))
    yield AgentEvent(event="done", payload=DoneEvent(
        status="completed" if state["reply"] and state["saved"] else "failed",
        saved=state["saved"], degraded=state["degraded"],
    ))
