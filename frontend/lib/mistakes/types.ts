export type MistakeStatus = "open" | "reviewing" | "reviewed";
export type MistakeCategory = "待确认" | "概念不清" | "步骤遗漏" | "公式/代码错误" | "审题偏差" | "记忆遗忘" | "其他原因";
export type ReviewOutcome = "needs_work" | "improved" | "confident";
export interface MistakeOrigin {
  resource_title: string; catalog_id: string; item_id: number | null; goal_id: string; node_title: string;
}
export interface MistakeReflection {
  mistake_id: string; category: MistakeCategory; cause: string; evidence: string[];
  remedial_goal: string; difficulty: number; confirmed: boolean; confirmed_at: number | null;
  basis: "review_prompt" | "learner_confirmed";
}
export interface RemedialStep {
  task_id: string; resource_type: string; objective: string; rationale: string; estimated_minutes: number;
}
export interface MistakePlan {
  mistake_id: string; remedial_goal: string; steps: RemedialStep[]; summary: string; strategy: string;
}
export interface MistakeResource {
  resource_id: string; mistake_id: string; type: string; title: string; href: string;
  source_label: string; summary: string; reason: string;
}
export interface MistakeResourcePack {
  mistake_id: string; resources: MistakeResource[]; query: string; message: string;
}
export interface AttemptInput { answer: string; reflection: string; outcome: ReviewOutcome }
export interface ReviewAttempt extends AttemptInput { attempt_id: string; created_at: number }
export interface PathLink { item_id: number; goal_id: string; step_id: string; title: string }
export interface MistakeAnalysis {
  origin: MistakeOrigin; reflection: MistakeReflection | null; remedial_plan: MistakePlan | null;
  targeted_resources: MistakeResourcePack | null; attempts: ReviewAttempt[];
  path_links: PathLink[]; reviewed_at: number | null;
}
export interface MistakeItem {
  mistake_id: string; question: string; answer: string; expected: string; concept: string;
  source_resource_id: string; status: MistakeStatus; analysis: MistakeAnalysis;
  created_at: number; degraded: string[];
}
export interface MistakeInput {
  question: string; answer: string; expected: string; concept: string;
  source_resource_id: string; source_catalog_id: string; source_item_id: number | null;
}
export interface EntryContext {
  id?: string; topic?: string; create?: string; resource?: string; catalog?: string;
  node?: string; question?: string;
}
export type MistakeAction = "create" | "reflect" | "plan" | "resources" | "cause" | "attempt" | "review" | "reopen" | "path";
export const STATUS_LABEL: Record<MistakeStatus, string> = { open: "待复盘", reviewing: "复盘中", reviewed: "已复盘" };
export const OUTCOME_LABEL: Record<ReviewOutcome, string> = { needs_work: "仍有疑问", improved: "已有改进", confident: "能独立解释" };
export const CAUSES: MistakeCategory[] = ["概念不清", "步骤遗漏", "公式/代码错误", "审题偏差", "记忆遗忘", "其他原因"];
export function dateLabel(value: number): string {
  return value ? new Date(value * 1000).toLocaleDateString("zh-CN", { month: "short", day: "numeric" }) : "时间未记录";
}
