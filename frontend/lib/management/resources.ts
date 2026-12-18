import { authFetch } from "@/lib/apiClient";
import type { CreateLibraryResource, LibraryEntry, LibraryTopic, LearningUnit } from "@/lib/resourceLibraryApi";

export type CatalogState = "draft" | "published" | "withdrawn";
export interface CatalogCounts { draft: number; published: number; withdrawn: number }
export interface ManagedCatalogEntry {
  resource: LibraryEntry; state: CatalogState; version: number; unit_ids: string[];
  updated_at: string; updated_by: string; saved_count: number;
}
export interface CatalogIndexReport { status: "ready" | "removed" | "pending" | "disabled"; indexed: number; message: string }
export interface ManagedCatalogDetail extends ManagedCatalogEntry { content: string; index_report: CatalogIndexReport | null }
export interface CatalogInput extends CreateLibraryResource {
  topic_id: string; level: string; unit_ids: string[]; source_published_at: string | null; version_note: string; expected_version?: number;
}
export interface CatalogPage {
  items: ManagedCatalogEntry[]; total: number; page: number; page_size: number; counts: CatalogCounts;
}
export interface CatalogOptions { topics: LibraryTopic[]; units: LearningUnit[] }
interface ApiProblem { detail?: string | Array<{ msg: string }> }

const base = `${process.env.NEXT_PUBLIC_API_BASE ?? "/api"}/admin/resources`;
async function request<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await authFetch(`${base}${path}`, token, { ...init, cache: "no-store", headers: { "Content-Type": "application/json" } });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as ApiProblem;
    const detail = typeof problem.detail === "string" ? problem.detail : problem.detail?.map((item) => item.msg).join("；");
    throw new Error(detail || `资源操作失败（${response.status}），请稍后重试。`);
  }
  return response.json() as Promise<T>;
}
export const getCatalogOptions = (token: string, signal?: AbortSignal) => request<CatalogOptions>(token, "/options", { signal });
export const getManagedCatalog = (token: string, query: string, state: string, page: number, signal?: AbortSignal) => request<CatalogPage>(token, `?q=${encodeURIComponent(query)}&state=${state}&page=${page}`, { signal });
export const getManagedResource = (token: string, id: string, signal?: AbortSignal) => request<ManagedCatalogDetail>(token, `/${encodeURIComponent(id)}`, { signal });
export const saveManagedResource = (token: string, input: CatalogInput, id?: string) => request<ManagedCatalogDetail>(token, id ? `/${encodeURIComponent(id)}` : "", { method: id ? "PUT" : "POST", body: JSON.stringify(input) });
export const changeResourceState = (token: string, item: ManagedCatalogDetail, action: "publish" | "withdraw") => request<ManagedCatalogDetail>(token, `/${encodeURIComponent(item.resource.resource_id)}/state`, { method: "POST", body: JSON.stringify({ action, expected_version: item.version }) });

export const syncResourceIndex = (token: string, id: string) => request<CatalogIndexReport>(token, `/${encodeURIComponent(id)}/index`, { method: "POST" });

export const CATALOG_STATES: Record<CatalogState, string> = { draft: "草稿", published: "已发布", withdrawn: "已下架" };
export const RESOURCE_KINDS = { doc: "站内知识卡", quiz: "站内练习", code: "代码示例", official_doc: "官方文档", blog: "作者博客", oer: "公开课程", external_video: "外部视频", reading: "延伸阅读" };
export const isInternal = (type: string) => ["doc", "quiz", "code"].includes(type);
export const blankResource = (): CatalogInput => ({ type: "doc", title: "", summary: "", author: "", language: "中文", tags: [], href: "", content: "", estimated_minutes: null, topic_id: "python", level: "入门", unit_ids: [], source_published_at: null, version_note: "", course_id: "", course_title: "", chapter_title: "", chapter_count: 0, access_note: "" });
export function resourceInput(item: ManagedCatalogDetail): CatalogInput {
  const r = item.resource;
  return { type: r.type as CatalogInput["type"], title: r.title, summary: r.summary, author: r.author, language: r.language, tags: r.tags, href: r.href ?? "", content: item.content, estimated_minutes: r.estimated_minutes ?? null, topic_id: r.topic_id, level: r.level, unit_ids: item.unit_ids, source_published_at: r.published_at || null, version_note: r.version_note, course_id: r.course_id, course_title: r.course_title, chapter_title: r.chapter_title, chapter_count: r.chapter_count, access_note: r.access_note };
}
