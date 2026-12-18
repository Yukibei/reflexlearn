from __future__ import annotations

from .models import (
    ProfileSignal, ResourceKind, StoredNode, StoredResource, TodayCurrentNode,
    TodayData, TodayLearningPathNode, TodayOverview, TodayPathResource,
    TodayResource, TodaySummary, TodayTask,
)

RESOURCE_KINDS: dict[str, ResourceKind] = {
    "doc": "ai_document", "video": "external_video", "reading": "oer",
    "ai_document": "ai_document", "external_video": "external_video", "quiz": "quiz",
    "official_doc": "official_doc", "oer": "oer", "user_upload": "user_upload",
}


def node_resources(node: StoredNode, resources: list[StoredResource]) -> list[StoredResource]:
    return [
        resource for resource in resources
        if resource.resource_id in node.material_ids
    ]


def build_today_summary(data: TodayData) -> TodaySummary:
    goal = next((goal for goal in data.goals if goal.space_id == data.selected_space_id), None)
    # 已经开始的节点优先；否则取顺序中的第一个未完成节点。
    current = next((node for node in data.nodes if node.mastery_status == "in_progress"), None)
    if current is None:
        current = next((node for node in data.nodes if node.mastery_status != "done"), None)
    done_count = sum(node.mastery_status == "done" for node in data.nodes)
    overview = TodayOverview(
        selected_space_id=data.selected_space_id, goals=data.goals,
        selection_changed=data.selection_changed, path_id=data.path_id,
        node_count=len(data.nodes), done_count=done_count,
        resource_count=len({resource.resource_id for resource in data.resources}),
        review_count=data.review_count,
    )
    if goal is None:
        title, greeting = "创建你的第一个学习目标", "从一个学习目标开始"
        reason = "告诉 AI 导师你想学什么、已有基础和可用时间。"
    elif not data.nodes:
        overview.state = "no_path"
        title, greeting = "为这个目标制定学习路线", "为你的目标安排下一步"
        reason = f"“{goal.title}”尚无学习节点，可先与 AI 导师讨论并生成路线。"
    elif current is None:
        overview.state = "completed"
        title, greeting = "回顾这条学习路线", "这条学习路线已完成"
        reason = "所有节点均已标记完成；可以通过练习检验理解，再决定下一步。"
    else:
        overview.state = "ready"
        title = current.concept or current.objective or "未命名节点"
        greeting = "接着完成当前学习节点" if current.mastery_status == "in_progress" else "下一步学习已经就绪"
        reason = current.objective or current.rationale or "按路线推进这一学习节点。"
        overview.current_node = TodayCurrentNode(
            item_id=current.item_id, title=title, status=current.mastery_status,
        )
        _estimate(overview, node_resources(current, data.resources))
    nodes = [_path_node(node, current, data.resources) for node in data.nodes]
    return TodaySummary(
        user_id=data.user_id, greeting=greeting, overview=overview,
        current_goal=goal.title if goal else "",
        progress=round(done_count / len(nodes), 4) if nodes else 0.0,
        main_task=TodayTask(
            title=title, reason=reason, estimated_minutes=overview.estimated_minutes,
            space_id=goal.space_id if goal else "", space_name=goal.title if goal else "",
            path_node=overview.current_node.title if overview.current_node else "",
            primary_action=(
                "查看当前节点" if current else "回顾学习路线" if data.nodes
                else "查看学习目标" if goal else "创建学习目标"
            ),
        ),
        path_nodes=nodes,
        path_recommendation=f"当前展示邻近节点，共 {len(nodes)} 步；柱高仅表示状态示意。" if nodes else "尚未生成学习路线。",
        resources=[_resource(resource) for resource in data.resources[:8]],
        tutor_prompt=(
            "先聊聊你想学什么、已有基础和可用时间。" if goal is None
            else "还没有路线，可以先和导师讨论如何拆解这个目标。" if not data.nodes
            else "遇到卡点时，可以带着具体问题请导师讲解。" if current
            else "路线已完成，可以和导师讨论如何检验理解、安排下一步。"
        ),
        review_queue=data.reviews,
        quick_actions=[
            ProfileSignal(label="上传课程资料", value="/knowledge"),
            ProfileSignal(label="录入一道错题", value="/mistakes"),
            ProfileSignal(label="生成一组练习", value="/chat"),
            ProfileSignal(label="创建学习目标", value="/spaces"),
        ],
    )


def _estimate(overview: TodayOverview, resources: list[StoredResource]) -> None:
    known = [resource.estimated_minutes for resource in resources if resource.estimated_minutes]
    if not known:
        return
    # 不再叠加任务默认时长，也不把未知时长当成零。
    overview.estimated_minutes = sum(known)
    overview.estimate_source = (
        f"依据当前节点 {len(known)} 份资源记录的预计时长；不含额外练习或操作时间"
        if len(known) == len(resources)
        else f"仅计入 {len(known)}/{len(resources)} 份资源的预计时长，其余时长未知"
    )


def _path_node(
    node: StoredNode, current: StoredNode | None, resources: list[StoredResource],
) -> TodayLearningPathNode:
    return TodayLearningPathNode(
        id=str(node.item_id), item_id=node.item_id,
        title=node.concept or node.objective or "未命名节点",
        status="done" if node.mastery_status == "done" else "current" if node == current else "next",
        study_status=node.mastery_status,
        summary=node.objective or node.rationale,
        resources=[
            TodayPathResource(
                resource_id=resource.resource_id, title=resource.title, type=resource.type,
                pinned=resource.resource_id == node.pinned_resource_id,
            ) for resource in node_resources(node, resources)
        ],
    )


def _resource(resource: StoredResource) -> TodayResource:
    return TodayResource(
        id=resource.resource_id, type=RESOURCE_KINDS.get(resource.type, "ai_document"),
        title=resource.title, href=resource.href, provider=resource.provider,
        source_label=resource.source_label or "已保存资源",
        estimated_minutes=resource.estimated_minutes, reason=resource.reason,
    )
