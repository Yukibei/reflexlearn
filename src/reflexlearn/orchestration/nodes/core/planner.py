from __future__ import annotations

import json
import uuid
from typing import Literal, Optional

from pydantic import BaseModel, Field, ValidationError

from reflexlearn.common.config import get_settings
from reflexlearn.orchestration.state import AgentState, ResourceTask
from reflexlearn.orchestration.schemas import ResourceSpec
from reflexlearn.memory.recursive_summary import get_context


class PlanItem(BaseModel):
    type: ResourceSpec.model_fields["type"].annotation
    concept_ids: list[str] = Field(default_factory=list)
    difficulty: float = Field(default=0.5, ge=0, le=1)
    style_hint: str = ""
    constraints: list[str] = Field(default_factory=list)


class PlanOutput(BaseModel):
    tasks: list[PlanItem] = Field(min_length=1, max_length=6)
    collab_mode: Optional[Literal["central", "pipeline", "debate"]] = None


SUPPORTED_TYPES = {"doc", "quiz", "mindmap", "code", "reading", "video"}

PIPELINE_KEYWORDS = (
    "系统", "路径", "循序渐进", "从入门到", "分阶段",
    "进阶", "体系", "由浅入深", "学习路线", "step by step",
)

DEBATE_KEYWORDS = (
    "辩论", "争议", "对比", "优劣", "利弊", "该不该", "是否应该",
    "哪个更好", "之争", "孰优孰劣", "正方", "反方", "vs",
)


def _infer_collab_mode(goal: str, llm_mode: Optional[str], tasks: list) -> str:
    """议题对比优先于步骤依赖；只有多任务才使用流水线。"""
    if llm_mode in {"central", "pipeline", "debate"}:
        return llm_mode
    goal_lower = (goal or "").lower()
    if any(kw.lower() in goal_lower for kw in DEBATE_KEYWORDS):
        return "debate"
    if any(kw.lower() in goal_lower for kw in PIPELINE_KEYWORDS) and len(tasks) >= 2:
        return "pipeline"
    return "central"


def _forced_collab_mode(raw: str) -> str | None:
    mode = (raw or "").strip().lower()
    return mode if mode in {"central", "pipeline", "debate"} else None


async def planner_node(state: AgentState) -> dict:
    goal = state.get("learning_goal", "")
    profile = state.get("learner_profile", {})
    llm = state.get("_llm")
    type_hints = _resource_type_hints(state.get("resource_type_hints", []))
    settings = get_settings()

    plan: list[PlanItem] = []
    llm_mode: Optional[str] = None
    if settings.enable_llm_planner:
        plan, llm_mode = await _plan_with_llm(
            goal, profile, state.get("reflections", []), llm, state.get("summary_layers", []),
            state.get("resource_recommendations", ""),
        )
    if not plan:
        plan = _fallback_plan(goal, profile, type_hints=type_hints)
        llm_mode = None
    if type_hints:
        plan = _apply_resource_type_hints(plan, type_hints, goal, profile)

    tasks = [_to_resource_task(item) for item in plan]
    collab_mode = _forced_collab_mode(settings.eval_force_collab_mode)
    if collab_mode is None:
        collab_mode = _infer_collab_mode(goal, llm_mode, plan)
    result = {"plan": tasks, "collab_mode": collab_mode, "iteration": state.get("iteration", 0) + 1}
    # 辩论议题通过 conflict 进入 gate→debate→judge。
    if collab_mode == "debate":
        result["conflict"] = _build_debate_conflict(goal, profile)
    return result


async def _plan_with_llm(
    goal: str,
    profile: dict,
    reflections: list[dict],
    llm,
    summary_layers: list[str] | None = None,
    resource_recommendations: str = "",
) -> tuple[list[PlanItem], Optional[str]]:
    if llm is None:
        return [], None

    # L1 多轮：历史摘要注入 system prompt 末尾（仿 reflections 注入），非空才注入 → 单轮零回归
    system_content = (
        "你是 ReflexLearn 的 Planner Agent。"
        "请把学习目标拆成 1 到 4 个可执行资源任务。"
        "只输出 JSON，格式为 {\"tasks\": [...]}。"
        "tasks 中每项必须包含 type、concept_ids、difficulty、style_hint、constraints。"
        "type 只能使用 doc、quiz、mindmap、code、reading、video。"
        "learner_profile.confirmed_context 是用户确认的基础、偏好与时间约束，优先据此安排难度和任务，"
        "并在约束中说明对应依据；其中0至4等级是自评，不得当成测验成绩。"
        "resource_recommendations 是可选的真实目录及排序依据，不是原文证据，也不代表已保存或绑定。"
    )
    summary_ctx = get_context(summary_layers or [])
    if summary_ctx:
        system_content += f"\n\n【历史对话摘要】（用于理解多轮上下文，勿直接复述）：\n{summary_ctx}"

    messages = [
        {
            "role": "system",
            "content": system_content,
        },
        {
            "role": "user",
            "content": json.dumps(
                {
                    "learning_goal": goal,
                    "learner_profile": profile,
                    "reflections": reflections[:3],
                    "resource_recommendations": resource_recommendations,
                },
                ensure_ascii=False,
            ),
        },
    ]

    try:
        completion = await llm.complete(
            messages,
            task_type="planning",
            schema=PlanOutput,
            temperature=0.1,
        )
        output = PlanOutput.model_validate_json(completion.text)
        items = [_normalize_item(item, goal, profile) for item in output.tasks]
        return items, output.collab_mode
    except (ValidationError, ValueError, json.JSONDecodeError, AttributeError):
        return [], None
    except Exception:
        return [], None


def _build_debate_conflict(goal: str, profile: dict) -> dict:
    """为辩论模式构造围绕学习目标的正反方证据 chunks。字段对齐 debate._fallback_position：
    source→perspective、content→claim/evidence_summary、relevance_score→confidence。
    离线无 LLM 时即以此内容辩论；有 LLM 时由 debater 在此基础上深化。"""
    topic = goal or "该学习议题"
    weak = "、".join(profile.get("weak_points", []) or [])
    con_tail = f"，尤其需结合学习者薄弱点（{weak}）审慎评估" if weak else ""
    chunks = [
        {
            "source": "正方 / 支持派",
            "content": (
                f"针对「{topic}」，正方主张：该方法 / 结论在主流场景下成立且收益明确，"
                "有成熟实践与典型案例支撑、落地成本可控，应优先采用。"
            ),
            "relevance_score": 0.7,
        },
        {
            "source": "反方 / 审慎派",
            "content": (
                f"针对「{topic}」，反方主张：结论需附加前提与边界条件，"
                f"在特定数据规模 / 任务类型下可能失效{con_tail}，不宜无条件套用。"
            ),
            "relevance_score": 0.6,
        },
    ]
    return {"has_conflict": True, "topic": topic, "chunks": chunks}


def _fallback_item(goal: str, profile: dict) -> PlanItem:
    return PlanItem(
        type="doc",
        concept_ids=[goal or "学习目标"],
        difficulty=_profile_difficulty(profile),
        style_hint=profile.get("cognitive_style", "active"),
        constraints=["控制在 500 字以内", "包含示例", "优先解释薄弱点"],
    )


def _fallback_plan(
    goal: str,
    profile: dict,
    *,
    type_hints: list[str] | None = None,
) -> list[PlanItem]:
    """模型不可用时按已有规则安排资源任务；规则规划不代表已生成或核验内容。"""
    hints = _resource_type_hints(type_hints)
    if hints:
        return [_hinted_item(None, type_hint, goal, profile) for type_hint in hints]

    concept = goal or "学习目标"
    difficulty = _profile_difficulty(profile)
    style = profile.get("cognitive_style", "active")
    extras = [
        ("mindmap", ["层级清晰", "覆盖核心概念与常见误区"]),
        ("quiz", ["3 道题", "含答案与解析"]),
        ("code", ["可运行", "含运行说明与要点"]),
        ("reading", ["3-5 项进阶材料", "由易到难", "标注类型与推荐理由"]),
        ("video", ["3-5 个分镜", "含画面与旁白文案", "可作视频生成输入"]),
    ]
    plan = [_fallback_item(goal, profile)]
    plan += [
        PlanItem(
            type=t,
            concept_ids=[concept],
            difficulty=difficulty,
            style_hint=style,
            constraints=c,
        )
        for t, c in extras
    ]
    return plan


def _resource_type_hints(raw: list[str] | None) -> list[str]:
    hints: list[str] = []
    for item in raw or []:
        if item in SUPPORTED_TYPES and item not in hints:
            hints.append(item)
    return hints


def _apply_resource_type_hints(
    plan: list[PlanItem],
    hints: list[str],
    goal: str,
    profile: dict,
) -> list[PlanItem]:
    by_type: dict[str, PlanItem] = {}
    for item in plan:
        by_type.setdefault(item.type, item)
    return [_hinted_item(by_type.get(type_hint), type_hint, goal, profile) for type_hint in hints]


def _hinted_item(item: PlanItem | None, type_hint: str, goal: str, profile: dict) -> PlanItem:
    if item is not None:
        return PlanItem(
            type=type_hint,
            concept_ids=item.concept_ids,
            difficulty=item.difficulty,
            style_hint=item.style_hint,
            constraints=item.constraints,
        )
    base = _fallback_item(goal, profile)
    return PlanItem(
        type=type_hint,
        concept_ids=base.concept_ids,
        difficulty=base.difficulty,
        style_hint=base.style_hint,
        constraints=base.constraints,
    )


def _normalize_item(item: PlanItem, goal: str, profile: dict) -> PlanItem:
    resource_type = item.type if item.type in SUPPORTED_TYPES else "doc"
    concept_ids = item.concept_ids or [goal or "学习目标"]
    style_hint = item.style_hint or profile.get("cognitive_style", "active")
    constraints = item.constraints or ["结构清晰", "匹配学习者画像"]

    return PlanItem(
        type=resource_type,
        concept_ids=concept_ids,
        difficulty=item.difficulty,
        style_hint=style_hint,
        constraints=constraints,
    )


def _profile_difficulty(profile: dict) -> float:
    knowledge = profile.get("knowledge_base", {})
    if not knowledge:
        return 0.5
    avg_mastery = sum(knowledge.values()) / len(knowledge)
    return min(max(0.25 + avg_mastery * 0.5, 0.2), 0.8)


def _to_resource_task(item: PlanItem) -> ResourceTask:
    spec = ResourceSpec(
        type=item.type,
        concept_ids=item.concept_ids,
        difficulty=item.difficulty,
        style_hint=item.style_hint,
        constraints=item.constraints,
    )
    return {
        "task_id": str(uuid.uuid4())[:8],
        "type": item.type,
        "spec": spec.model_dump(),
        "status": "pending",
        "attempts": 0,
        "result_ref": None,
    }
