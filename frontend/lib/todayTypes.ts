export type TodayResourceKind =
  | "external_video"
  | "ai_document"
  | "quiz"
  | "official_doc"
  | "oer"
  | "user_upload";

export type TodayPathStatus = "done" | "current" | "next";

export type TodayNodeStatus = "not_started" | "in_progress" | "done";

export interface TodayOverview {
  state: "no_goal" | "no_path" | "ready" | "completed";
  selected_space_id: string;
  goals: { space_id: string; title: string }[];
  selection_changed: boolean;
  path_id: number | null;
  node_count: number;
  done_count: number;
  resource_count: number;
  review_count: number;
  current_node: { item_id: number; title: string; status: TodayNodeStatus } | null;
  estimated_minutes: number | null;
  estimate_source: string;
}

export interface TodayTask {
  title: string;
  reason: string;
  estimated_minutes: number | null;
  space_id: string;
  space_name: string;
  path_node: string;
  primary_action: string;
}

export interface TodayResource {
  id: string;
  type: TodayResourceKind;
  title: string;
  provider: string;
  source_label: string;
  estimated_minutes: number | null;
  reason: string;
  href: string;
  embed_url: string;
  usage_mode: string;
  source_policy: string;
}

export interface TodayPathResource {
  resource_id: string;
  title: string;
  type?: string;
  pinned?: boolean;
}

export interface TodayLearningPathNode {
  id: string;
  title: string;
  status: TodayPathStatus;
  study_status: TodayNodeStatus;
  summary: string;
  item_id?: number | null;
  resources?: TodayPathResource[];
}

export interface TodayProfileSignal {
  kind: "preference" | "focus";
  label: string;
  value: string;
  scope: "account" | "goal";
  basis: string;
}

export interface TodayReviewItem {
  mistake_id: string;
  topic: string;
  reason: string;
  due_label: string;
}

export interface TodaySummary {
  overview: TodayOverview;
  user_id: string;
  greeting: string;
  current_goal: string;
  progress: number;
  main_task: TodayTask;
  path_nodes: TodayLearningPathNode[];
  path_recommendation: string;
  resources: TodayResource[];
  tutor_prompt: string;
  quick_actions: Pick<TodayProfileSignal, "label" | "value">[];
  goal_profile: {
    formats: string[];
    weekly_minutes: number | null;
    assessments: { concept: string; level: number; evidence: string }[];
  };
  profile_signals: TodayProfileSignal[];
  review_queue: TodayReviewItem[];
  degraded: string[];
}

export interface TodayTaskView {
  title: string;
  reason: string;
  estimatedMinutes: number | null;
  spaceId: string;
  spaceName: string;
  pathNode: string;
  primaryAction: string;
}

export interface TodayResourceView {
  id: string;
  type: TodayResourceKind;
  title: string;
  provider: string;
  sourceLabel: string;
  estimatedMinutes: number | null;
  reason: string;
  href: string;
}

export interface TodayReviewItemView {
  mistakeId: string;
  topic: string;
  reason: string;
  dueLabel: string;
}

export interface TodayQuickActionView {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: "upload" | "mistake" | "practice" | "goal";
}

export interface TodaySummaryView {
  overview: TodayOverview;
  userId: string;
  greeting: string;
  currentGoal: string;
  progress: number;
  mainTask: TodayTaskView;
  pathNodes: TodayLearningPathNode[];
  pathRecommendation: string;
  resources: TodayResourceView[];
  tutorPrompt: string;
  quickActions: TodayQuickActionView[];
  goalProfile: {
    formats: string[];
    weeklyMinutes: number | null;
    assessments: TodaySummary["goal_profile"]["assessments"];
  };
  profileSignals: TodayProfileSignal[];
  reviewQueue: TodayReviewItemView[];
  degraded: string[];
}
