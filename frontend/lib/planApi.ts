import { apiJson } from "@/lib/apiClient";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

export type PlanItemStatus = "not_started" | "in_progress" | "done";

export interface PathOpResult {
  ok: boolean;
  item_id: number;
  mastery_status: string;
  goal_progress: number;
  done_items: number;
  total_items: number;
  degraded: string[];
}

export async function updatePlanItemStatus(
  token: string,
  itemId: number,
  status: PlanItemStatus,
  note = "",
  resourceIds: string[] = [],
): Promise<PathOpResult> {
  const result = await apiJson<PathOpResult>(`${API_BASE}/plan/items/${itemId}/status`, token, {
    method: "PATCH",
    body: JSON.stringify({ status, note, resource_ids: resourceIds }),
  });
  if (!result.ok || result.degraded.length) throw new Error("节点未保存，请稍后重试。");
  return result;
}

/** 把资源显式绑定到路径节点；resourceId 传空串则解绑。 */
export function pinResourceToItem(
  token: string,
  itemId: number,
  resourceId: string,
): Promise<PathOpResult> {
  return apiJson<PathOpResult>(`${API_BASE}/plan/items/${itemId}/resource`, token, {
    method: "PUT",
    body: JSON.stringify({ resource_id: resourceId }),
  });
}
