import type { SpacePathStep } from "@/lib/types";

export function stepKey(step: SpacePathStep): string {
  return step.item_id ? `path-item-${step.item_id}` : `step-${step.sequence}-${step.task_ref}`;
}

export function stepTitle(step: SpacePathStep): string {
  const title = step.concept || step.objective.split("\n")[0] || `学习节点 ${step.sequence}`;
  return title.replace(/^第[一二三四五六七八九十百零〇\d]+阶段[：:]\s*/, "") || title;
}

export function stepStatus(step: SpacePathStep): string {
  if (step.mastery_status === "done") return "已完成";
  if (step.mastery_status === "in_progress") return "学习中";
  return "待开始";
}

export function nodeEstimate(step: SpacePathStep): string {
  const known = step.resources.filter((resource) => resource.estimated_minutes !== null && resource.estimated_minutes > 0);
  if (!known.length) return "时长待估";
  const minutes = known.reduce((sum, resource) => sum + (resource.estimated_minutes ?? 0), 0);
  return known.length === step.resources.length ? `资料预计 ${minutes} 分钟` : `已标时长 ${minutes} 分钟`;
}
