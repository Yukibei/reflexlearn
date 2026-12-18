import { authFetch } from "@/lib/apiClient";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

export async function saveNodeOutline(token: string, itemId: number, knowledgePoints: string[], objective: string): Promise<void> {
  const response = await authFetch(`${API_BASE}/plan/items/${itemId}/learning`, token, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ knowledge_points: knowledgePoints, objective }),
  });
  if (!response.ok) throw new Error("节点内容未保存，请检查知识点数量和长度后重试。");
}

export type MaterialKind = "doc" | "quiz" | "code" | "external_video" | "reading" | "official_doc";
export interface NodeMaterialInput {
  resource_id?: string;
  type?: MaterialKind;
  title?: string;
  content?: string;
  href?: string;
  estimated_minutes?: number | null;
}

export async function addNodeMaterial(token: string, itemId: number, input: NodeMaterialInput): Promise<void> {
  const response = await authFetch(`${API_BASE}/plan/items/${itemId}/materials`, token, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(response.status === 422 ? "资料未保存，请检查标题、具体来源链接或正文。" : "资料未保存，请稍后重试。");
}
