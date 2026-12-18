import { authFetch } from "@/lib/apiClient";
import { STATUS_LABEL, type AttemptInput, type MistakeCategory, type MistakeInput, type MistakeItem, type MistakeStatus } from "./types";

const BASE = `${process.env.NEXT_PUBLIC_API_BASE ?? "/api"}/mistakes`;
interface Problem { detail?: string | Array<{ msg: string }> }
async function request<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const response = await authFetch(`${BASE}${path}`, token, { cache: "no-store", ...init, headers });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as Problem;
    const detail = typeof problem.detail === "string" ? problem.detail : problem.detail?.map((item) => item.msg).join("；");
    throw new Error(detail || "错题暂时无法读取或保存，请稍后重试。");
  }
  return response.json() as Promise<T>;
}
function assertItem(item: MistakeItem): MistakeItem {
  if (!item || !(item.status in STATUS_LABEL) || !item.analysis?.origin
    || !Array.isArray(item.analysis.attempts) || !Array.isArray(item.analysis.path_links)) {
    throw new Error("错题接口尚未更新，请通过项目脚本重启后端后重新读取。");
  }
  return item;
}
async function write(token: string, path: string, method: string, body?: object): Promise<MistakeItem> {
  return assertItem(await request<MistakeItem>(token, path, { method, body: body ? JSON.stringify(body) : undefined }));
}
export async function getMistakes(token: string, signal?: AbortSignal): Promise<MistakeItem[]> {
  const response = await request<{ items: MistakeItem[] }>(token, "", { signal });
  if (!Array.isArray(response.items)) throw new Error("错题目录读取失败，请重新读取。");
  return response.items.map(assertItem);
}
export function createMistake(token: string, value: MistakeInput): Promise<MistakeItem> { return write(token, "", "POST", value); }
export function prepareMistake(token: string, id: string, action: "reflect" | "plan" | "resources"): Promise<MistakeItem> {
  return write(token, `/${encodeURIComponent(id)}/${action}`, "POST");
}
export function confirmCause(token: string, id: string, category: MistakeCategory, cause: string): Promise<MistakeItem> {
  return write(token, `/${encodeURIComponent(id)}/reflection`, "PATCH", { category, cause });
}
export function saveAttempt(token: string, id: string, value: AttemptInput): Promise<MistakeItem> {
  return write(token, `/${encodeURIComponent(id)}/attempts`, "POST", value);
}
export function setReviewStatus(token: string, id: string, review_status: MistakeStatus): Promise<MistakeItem> {
  return write(token, `/${encodeURIComponent(id)}/review`, "PATCH", { review_status });
}
export function insertRemedialStep(token: string, id: string, after_item_id: number, step_id: string): Promise<MistakeItem> {
  return write(token, `/${encodeURIComponent(id)}/path`, "POST", { after_item_id, step_id });
}
