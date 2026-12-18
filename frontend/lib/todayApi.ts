import { apiJson, authFetch } from "@/lib/apiClient";
import { FORMATS } from "@/lib/learner/types";
import type {
  TodayResource,
  TodayResourceView,
  TodayReviewItem,
  TodayReviewItemView,
  TodayProfileSignal,
  TodayQuickActionView,
  TodaySummary,
  TodaySummaryView,
} from "@/lib/types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

export async function getTodaySummary(token: string, signal?: AbortSignal): Promise<TodaySummaryView> {
  const summary = await apiJson<TodaySummary>(`${API_BASE}/today`, token, {
    signal, cache: "no-store",
  });
  return mapTodaySummary(summary);
}

export async function selectTodayGoal(token: string, spaceId: string): Promise<void> {
  const response = await authFetch(`${API_BASE}/today/goal`, token, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ space_id: Number(spaceId) }),
  });
  if (!response.ok) {
    throw new Error(response.status === 404
      ? "这个目标已不可选，请刷新后重试。"
      : "学习主线未能保存，请重试。");
  }
}

export function mapTodaySummary(summary: TodaySummary): TodaySummaryView {
  return {
    overview: summary.overview,
    userId: summary.user_id,
    greeting: summary.greeting,
    currentGoal: summary.current_goal,
    progress: summary.progress,
    mainTask: {
      title: summary.main_task.title,
      reason: summary.main_task.reason,
      estimatedMinutes: summary.main_task.estimated_minutes,
      spaceId: summary.main_task.space_id,
      spaceName: summary.main_task.space_name,
      pathNode: summary.main_task.path_node,
      primaryAction: summary.main_task.primary_action,
    },
    pathNodes: summary.path_nodes,
    pathRecommendation: summary.path_recommendation,
    resources: summary.resources.map(mapTodayResource),
    tutorPrompt: summary.tutor_prompt,
    quickActions: summary.quick_actions.map((action, index) => {
      const mapped = mapQuickAction(action, index);
      if (mapped.icon !== "practice") return mapped;
      const topic = summary.overview.current_node?.title;
      return { ...mapped, description: topic ? `围绕“${topic}”出题` : "与导师讨论练习主题",
        href: topic ? `/chat?action=practice&topic=${encodeURIComponent(topic)}` : "/chat",
      };
    }),
    goalProfile: {
      formats: summary.goal_profile.formats.flatMap((code) => {
        const format = FORMATS.find((option) => option.value === code);
        return format ? [format.label] : [];
      }),
      weeklyMinutes: summary.goal_profile.weekly_minutes,
      assessments: summary.goal_profile.assessments,
    },
    profileSignals: summary.profile_signals,
    reviewQueue: summary.review_queue.map(mapTodayReviewItem),
    degraded: summary.degraded,
  };
}

function mapQuickAction(action: Pick<TodayProfileSignal, "label" | "value">, index: number): TodayQuickActionView {
  const iconByHref: Record<string, TodayQuickActionView["icon"]> = {
    "/knowledge": "upload",
    "/mistakes": "mistake",
    "/chat": "practice",
    "/spaces": "goal",
  };
  const descriptionByIcon: Record<TodayQuickActionView["icon"], string> = {
    upload: "补充讲义、截图或学习材料",
    mistake: "记录卡点并安排复盘",
    practice: "围绕当前薄弱点出题",
    goal: "开启一条新的学习主线",
  };
  const hrefByIcon: Record<TodayQuickActionView["icon"], string> = {
    upload: "/knowledge",
    mistake: "/mistakes?create=1",
    practice: "/chat?action=practice",
    goal: "/spaces?create=1",
  };
  const icon = iconByHref[action.value] ?? "goal";
  return {
    id: `${icon}-${index}`,
    label: action.label,
    description: descriptionByIcon[icon],
    href: hrefByIcon[icon],
    icon,
  };
}

function mapTodayResource(resource: TodayResource): TodayResourceView {
  return {
    id: resource.id,
    type: resource.type,
    title: resource.title,
    provider: resource.provider,
    sourceLabel: resource.source_label,
    estimatedMinutes: resource.estimated_minutes,
    reason: resource.reason,
    href: resource.href,
  };
}

function mapTodayReviewItem(item: TodayReviewItem): TodayReviewItemView {
  return {
    mistakeId: item.mistake_id,
    topic: item.topic,
    reason: item.reason,
    dueLabel: item.due_label,
  };
}
