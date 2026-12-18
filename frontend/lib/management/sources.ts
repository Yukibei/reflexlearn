import { authFetch } from "@/lib/apiClient";
import type { CatalogIndexReport, CatalogInput } from "./resources";
import type { TutorialSite } from "@/lib/resources/tutorials";

export type ItemState = "ready" | "changed" | "missing" | "error";
export interface SyncRun {
  run_id: string; source: TutorialSite; mode: "full" | "retry_errors"; state: "running" | "completed" | "partial" | "failed" | "interrupted";
  phase: string; total: number; processed: number; created: number; published: number; indexed: number;
  pending: number; unchanged: number; changed: number; failed: number; missing: number; excluded: number;
  discovery_complete: boolean; notes: string[]; started_at: string | null; finished_at: string | null;
}
export interface SourceStatus {
  key: TutorialSite; name: string; href: string; total: number; published: number;
  changed: number; missing: number; errors: number; last_run: SyncRun | null;
}
export interface SourceItem {
  source: TutorialSite; href: string; title: string; path: string[]; position: number; state: ItemState;
  resource_id: string; catalog_state: string; catalog_version: number; note: string; checked_at: string | null;
  snapshot: { value: CatalogInput; path: string[]; position: number; fingerprint: string } | null;
}
export interface SourcePage { items: SourceItem[]; total: number; page: number; page_size: number }
interface ApiProblem { detail?: string | Array<{ msg: string }> }
async function request<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await authFetch(`${process.env.NEXT_PUBLIC_API_BASE ?? "/api"}/admin/sources${path}`, token, {
    ...init, cache: "no-store", headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as ApiProblem;
    throw new Error(typeof problem.detail === "string" ? problem.detail : problem.detail?.map((item) => item.msg).join("；") || `来源操作失败（${response.status}）`);
  }
  return response.json() as Promise<T>;
}
export const getSources = (token: string, signal?: AbortSignal) => request<SourceStatus[]>(token, "", { signal });
export const getSourceItems = (token: string, source: TutorialSite, state: string, query: string, page: number, signal?: AbortSignal) => request<SourcePage>(token, `/${source}/items?${new URLSearchParams({ state, q: query, page: String(page) })}`, { signal });
export const syncSource = (token: string, source: TutorialSite, publish: boolean, retryErrors = false) => request<SyncRun>(token, `/${source}/sync`, { method: "POST", body: JSON.stringify({ publish_new: publish, retry_errors: retryErrors }) });
export const applySourceItem = (token: string, item: SourceItem, publish: boolean) => request<{ item: SourceItem; index_report: CatalogIndexReport | null }>(token, `/${item.source}/apply?href=${encodeURIComponent(item.href)}`, { method: "POST", body: JSON.stringify({ expected_version: item.catalog_version, publish_new: publish }) });
export const ITEM_STATES: Record<ItemState, string> = { ready: "已核对", changed: "待审核", missing: "失效 / 移出目录", error: "核对失败" };
export const RUN_STATES: Record<SyncRun["state"], string> = { running: "同步中", completed: "核对完成", partial: "部分完成", failed: "同步失败", interrupted: "任务中断" };
