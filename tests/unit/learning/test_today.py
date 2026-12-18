from reflexlearn.learning.today import build_today_summary
from reflexlearn.learning.today.models import (
    StoredNode, StoredResource, TodayData, TodayGoal, TodayReviewItem,
)


def goal_data() -> TodayData:
    return TodayData(
        user_id="student-a",
        goals=[TodayGoal(space_id="1", title="Excel 自动化")],
        selected_space_id="1",
    )


def node(item_id: int, status: str = "not_started", pinned: str = "") -> StoredNode:
    return StoredNode(
        item_id=item_id, concept="读取表格", objective="读取一个本地表格",
        rationale="", mastery_status=status, pinned_resource_id=pinned,
    )


def resource(resource_id: str, minutes: int | None) -> StoredResource:
    return StoredResource(
        resource_id=resource_id, type="official_doc", title="表格文档",
        concept="读取表格", provider="课程资料", source_label="官方资料",
        estimated_minutes=minutes, reason="", href=f"/resources/{resource_id}",
    )


def test_new_account_has_no_synthetic_learning_facts():
    summary = build_today_summary(TodayData(user_id="new"))
    assert summary.overview.state == "no_goal"
    assert summary.progress == 0
    assert summary.path_nodes == []
    assert summary.resources == []
    assert summary.main_task.estimated_minutes is None
    assert summary.current_goal == ""


def test_goal_without_route_does_not_invent_completed_nodes():
    summary = build_today_summary(goal_data())
    assert summary.current_goal == "Excel 自动化"
    assert summary.overview.state == "no_path"
    assert summary.overview.node_count == 0
    assert summary.overview.current_node is None
    assert summary.path_nodes == []


def test_in_progress_node_takes_precedence_without_claiming_unstarted_is_in_progress():
    data = goal_data()
    data.nodes = [node(1, "done"), node(2), node(3, "in_progress")]
    summary = build_today_summary(data)
    assert summary.overview.current_node.item_id == 3
    assert summary.overview.current_node.status == "in_progress"
    assert summary.progress == round(1 / 3, 4)
    assert summary.path_nodes[1].study_status == "not_started"
    assert summary.path_nodes[1].status == "next"


def test_first_unstarted_node_is_current_but_remains_unstarted():
    data = goal_data()
    data.nodes = [node(1, "done"), node(2)]
    summary = build_today_summary(data)
    assert summary.overview.current_node.item_id == 2
    assert summary.overview.current_node.status == "not_started"
    assert summary.path_nodes[1].status == "current"
    assert summary.path_nodes[1].study_status == "not_started"


def test_completed_route_has_no_next_node_or_invented_estimate():
    data = goal_data()
    data.nodes = [node(1, "done")]
    summary = build_today_summary(data)
    assert summary.overview.state == "completed"
    assert summary.progress == 1
    assert summary.overview.current_node is None
    assert summary.overview.estimated_minutes is None


def test_totals_are_independent_of_preview_sizes():
    data = goal_data()
    data.resources = [resource(str(index), 5) for index in range(9)]
    data.review_count = 27
    data.reviews = [TodayReviewItem(mistake_id=f"m-{index}", topic=f"错题{index}") for index in range(6)]
    summary = build_today_summary(data)
    assert len(summary.resources) == 8
    assert summary.overview.resource_count == 9
    assert len(summary.review_queue) == 6
    assert summary.overview.review_count == 27


def test_estimate_counts_pinned_and_concept_match_once_and_reports_unknowns():
    data = goal_data()
    data.nodes = [node(1, pinned="1").model_copy(update={"material_ids": ["1", "2"]})]
    data.resources = [resource("1", 12), resource("2", None)]
    summary = build_today_summary(data)
    assert summary.overview.estimated_minutes == 12
    assert "1/2" in summary.overview.estimate_source
    assert summary.main_task.estimated_minutes == 12


def test_estimate_uses_only_current_node_resources():
    data = goal_data()
    data.nodes = [node(1)]
    unrelated = resource("other", 90).model_copy(update={"concept": "其他主题"})
    data.resources = [resource("1", None), unrelated]
    summary = build_today_summary(data)
    assert summary.overview.resource_count == 2
    assert summary.overview.estimated_minutes is None
