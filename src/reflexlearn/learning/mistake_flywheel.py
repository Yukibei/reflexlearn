from __future__ import annotations

import hashlib

from reflexlearn.learning.mistakes import MistakeItem
from reflexlearn.learning.review.models import MistakePlan, MistakeReflection, RemedialStep


def reflect_mistake(item: MistakeItem) -> MistakeReflection:
    if item.analysis.reflection and item.analysis.reflection.confirmed:
        return item.analysis.reflection
    concept = item.concept.replace("【演示】", "").strip() or "本题知识点"
    evidence = [f"原作答：{item.answer[:280]}"]
    if item.expected:
        evidence.append(f"参考要点（来源尚需核对）：{item.expected[:280]}")
    return MistakeReflection(
        mistake_id=item.mistake_id,
        category="待确认",
        cause="请对照题目要求、原作答和参考要点，确认最关键的差异。仅凭题目关键词无法判断真实错因。",
        evidence=evidence,
        remedial_goal=f"能独立说明「{concept}」的解题依据，并重新完成本题。",
    )


async def build_remedial_plan(
    item: MistakeItem, reflection: MistakeReflection | None = None,
) -> MistakePlan:
    reflection = reflection or reflect_mistake(item)
    if not reflection.confirmed:
        raise ValueError("请先确认错因，再安排补救步骤")
    concept = item.concept.replace("【演示】", "").strip() or "本题知识点"
    emphasis = {
        "概念不清": ("校准概念边界", "写出定义、适用条件，再举一个反例。"),
        "步骤遗漏": ("补全解题步骤", "逐步解释每一步为什么成立，标出原来跳过的位置。"),
        "公式/代码错误": ("核对推导与实现", "用一个最小算例核对符号、维度和中间结果；实践代码需要实际运行。"),
        "审题偏差": ("重新拆解题目", "圈出输入、要求和约束，用自己的话重新表述任务。"),
        "记忆遗忘": ("练习主动提取", "合上资料先回忆关键步骤，再与参考资料核对。"),
        "其他原因": ("验证自己的错因", reflection.cause),
        "待确认": ("找到关键差异", "先对照原作答与参考资料，确认错因再调整复盘计划。"),
    }
    title, instruction = emphasis[reflection.category]
    revision = hashlib.sha256(f"{reflection.confirmed_at}|{reflection.category}|{reflection.cause}".encode()).hexdigest()[:12]
    return MistakePlan(
        mistake_id=item.mistake_id, remedial_goal=reflection.remedial_goal,
        summary="按自己的错因调整步骤；完成步骤不等于已经掌握。",
        steps=[
            RemedialStep(task_id=f"compare-{revision}", resource_type="reading", objective=f"对照「{concept}」原作答",
                         rationale="区分题目要求、作答内容与参考依据，避免只记住答案。", estimated_minutes=5),
            RemedialStep(task_id=f"repair-{revision}", resource_type="doc", objective=f"{title}：{concept}",
                         rationale=instruction, estimated_minutes=10),
            RemedialStep(task_id=f"retry-{revision}", resource_type="quiz", objective="独立重新作答",
                         rationale="先收起参考解析，写下完整解题过程，再记录差异与自评。", estimated_minutes=10),
            RemedialStep(task_id=f"recall-{revision}", resource_type="reading", objective="隔一段时间再回顾",
                         rationale="自行安排回顾时间，检查能否脱离答案解释关键步骤；当前未自动设置提醒。",
                         estimated_minutes=5),
        ],
    )
