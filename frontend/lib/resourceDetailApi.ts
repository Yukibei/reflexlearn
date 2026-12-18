import { apiJson } from "@/lib/apiClient";
import type { LearningResource } from "@/lib/types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

export type StudyStatus = "unread" | "in_progress" | "done" | "reviewed";

export interface ResourceDetail {
  resource: LearningResource;
  can_edit: boolean;
  knowledge_doc_id: string;
  content: string;
  concept: string;
  study_status: StudyStatus;
  status_updated_at: number | null;
  goal_id: string;
  goal_title: string;
  related_open_mistakes: number;
  degraded: string[];
}

export interface StudyStatusResult {
  resource_id: string;
  study_status: StudyStatus;
  status_updated_at: number;
  degraded: string[];
}

export function getResourceDetail(token: string, resourceId: string, signal?: AbortSignal): Promise<ResourceDetail> {
  return apiJson<ResourceDetail>(
    `${API_BASE}/resources/${encodeURIComponent(resourceId)}/detail`,
    token,
    { signal, cache: "no-store" },
  );
}

export async function updateResourceStatus(
  token: string,
  resourceId: string,
  status: StudyStatus,
): Promise<StudyStatusResult> {
  const result = await apiJson<StudyStatusResult>(
    `${API_BASE}/resources/${encodeURIComponent(resourceId)}/status`,
    token,
    { method: "PATCH", body: JSON.stringify({ status }) },
  );
  if (result.degraded.length) throw new Error("资源状态未保存，请稍后重试。");
  return result;
}
