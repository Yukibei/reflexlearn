from __future__ import annotations

import json

from pydantic import ValidationError

from reflexlearn.common.config import get_settings
from reflexlearn.orchestration.state import AgentState
from reflexlearn.orchestration.schemas import LearnerProfile
from reflexlearn.memory.trim import trim_context, TrimConfig
from reflexlearn.memory.recursive_summary import get_context


async def profile_node(state: AgentState) -> dict:
    goal = state.get("learning_goal", "")
    llm = state.get("_llm")

    profile = None
    if get_settings().enable_llm_profile:
        profile = await _extract_with_llm(llm, state)
    if profile is None:
        profile = _fallback_profile(goal, state.get("learner_profile", {}))

    profile.confirmed_context = state.get("learner_profile", {}).get("confirmed_context", "")
    return {"learner_profile": profile.model_dump(), "iteration": state.get("iteration", 0) + 1}


async def _extract_with_llm(llm, state: AgentState) -> LearnerProfile | None:
    if llm is None:
        return None

    # L1 上下文工程：按语义重要性 + summary buffer 裁剪历史，替代朴素 messages[-8:]，
    # 兼容多轮长对话；结果仅供本次 LLM 调用，绝不回写 state["messages"]（add_messages reducer）。
    summary_ctx = get_context(state.get("summary_layers", []))
    trimmed = trim_context(state.get("messages", []), summary_ctx, TrimConfig.from_settings())

    messages = [
        {
            "role": "system",
            "content": (
                "你是学习者画像抽取 Agent。"
                "请根据对话历史抽取 LearnerProfile。"
                "knowledge_base 只有在对话包含明确的练习、测评结果及其评分依据时才能填写，缺乏依据则为空；"
                "weak_points 仅保留学习者明确表达的困难或有作答依据的问题，不把目标、先修内容直接当成薄弱点；"
                "preferences 仅记录对话中有依据的偏好，不能凭空推断，缺失则留空；"
                "当前目标与旧画像目标不同时，不沿用旧目标的困难和进度；"
                "cognitive_style 只能是 visual、verbal、active、reflective。"
                "只输出 JSON。"
            ),
        },
        {
            "role": "user",
            "content": json.dumps(
                {
                    "learning_goal": state.get("learning_goal", ""),
                    "messages": trimmed,
                    "existing_profile": state.get("learner_profile", {}),
                },
                ensure_ascii=False,
            ),
        },
    ]

    try:
        completion = await llm.complete(
            messages,
            task_type="profiling",
            schema=LearnerProfile,
            temperature=0.0,
        )
        return LearnerProfile.model_validate_json(completion.text)
    except (ValidationError, ValueError, json.JSONDecodeError, AttributeError):
        return None
    except Exception:
        return None


def _fallback_profile(goal: str, existing: dict | None = None) -> LearnerProfile:
    if not existing:
        return LearnerProfile(goal=goal)
    try:
        previous = LearnerProfile.model_validate(existing)
    except ValidationError:
        return LearnerProfile(goal=goal)

    # 新目标不能继承上一目标的困难和进度；缺数据时也不补造能力与偏好。
    if goal and goal.strip() != previous.goal.strip():
        return LearnerProfile(goal=goal, confirmed_context=previous.confirmed_context)
    return previous.model_copy(update={"goal": goal or previous.goal})
