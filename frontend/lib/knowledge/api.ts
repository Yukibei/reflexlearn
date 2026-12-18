import { authFetch } from "@/lib/apiClient";
import type { KnowledgeUploadResult } from "@/lib/types";
import type { ResourceSaved } from "@/lib/resourceLibraryApi";

const BASE = `${process.env.NEXT_PUBLIC_API_BASE ?? "/api"}/knowledge`;
export type DocumentStatus = "queued" | "processing" | "ready" | "partial" | "failed" | "unavailable";
export interface DocumentRecord {
  doc_id: string; title: string; course_id: string; format: string; visibility: string;
  created_at: string | null; status: DocumentStatus; indexed_chunks: number;
  section_count: number; tags: string[]; collection: string; message: string;
}
export interface DocumentSection { heading: string; text: string }
export interface DocumentDetail extends DocumentRecord { sections: DocumentSection[]; note: string }
export type DocumentUpdate = Pick<DocumentDetail, "doc_id"> & Partial<DocumentDetail>;
export interface DocumentEdit { title: string; collection: string; tags: string[] }
export type QuestionAction = "ask" | "explain" | "summarize" | "practice";
export interface DocumentAnswer {
  text: string;
  citations: Array<{ section: number; heading: string; excerpt: string }>;
  truncated: boolean;
}
export const STATUS_LABEL: Record<DocumentStatus, string> = {
  queued: "等待处理", processing: "正在处理", ready: "可检索", partial: "可阅读 · 索引未完成",
  failed: "解析未完成", unavailable: "需重新上传正文",
};

interface ApiProblem { detail?: string | Array<{ msg: string }> }

async function request<T>(url: string, token: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await authFetch(url, token, { cache: "no-store", ...init, headers });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as ApiProblem;
    const message = typeof problem.detail === "string" ? problem.detail : problem.detail?.map((item) => item.msg).join("；");
    throw new Error(message || (response.status === 404 ? "这份资料不存在或接口尚未就绪，请重新读取。" : "知识库暂时无法连接，请稍后重试。"));
  }
  return response.json() as Promise<T>;
}

export async function getDocuments(token: string, signal?: AbortSignal): Promise<DocumentRecord[]> {
  const result = await request<{ items: DocumentRecord[] }>(`${BASE}/documents`, token, { signal });
  if (!Array.isArray(result.items) || result.items.some((item) => !Array.isArray(item.tags) || !(item.status in STATUS_LABEL))) {
    throw new Error("知识库接口尚未更新，请重启后端后重新读取。");
  }
  return result.items;
}
export function getDocument(token: string, id: string, signal?: AbortSignal): Promise<DocumentDetail> {
  return request(`${BASE}/documents/${encodeURIComponent(id)}`, token, { signal });
}
export function editDocument(token: string, id: string, value: DocumentEdit): Promise<DocumentDetail> {
  return request(`${BASE}/documents/${encodeURIComponent(id)}`, token, { method: "PATCH", body: JSON.stringify(value) });
}
export function saveDocumentNote(token: string, id: string, note: string): Promise<{ saved: boolean }> {
  return request(`${BASE}/documents/${encodeURIComponent(id)}/note`, token, { method: "PUT", body: JSON.stringify({ note }) });
}
export function saveDocumentResource(token: string, id: string): Promise<ResourceSaved> {
  return request(`${BASE}/documents/${encodeURIComponent(id)}/resource`, token, { method: "POST" });
}
export function askDocument(token: string, id: string, section: number, question: string, action: QuestionAction, signal?: AbortSignal): Promise<DocumentAnswer> {
  return request(`${BASE}/documents/${encodeURIComponent(id)}/ask`, token, { method: "POST", body: JSON.stringify({ section, question, action }), signal });
}
export function uploadDocument(token: string, file: File, title: string, signal?: AbortSignal): Promise<KnowledgeUploadResult> {
  const data = new FormData();
  data.append("file", file); data.append("title", title.trim() || file.name); data.append("visibility", "private");
  return request(`${BASE}/upload`, token, { method: "POST", body: data, signal });
}
