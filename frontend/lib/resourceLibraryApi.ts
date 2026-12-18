import { authFetch } from "@/lib/apiClient";
import type { LearningResource } from "@/lib/types";
import type { ResourceSource } from "@/lib/resources/discoveryFilters";
import type { StudyStatus } from "@/lib/resourceDetailApi";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

export interface LibraryEntry extends LearningResource {
  catalog_id: string;
  topic_id: string;
  level: string;
  version_note: string;
  summary: string;
  author: string;
  language: string;
  tags: string[];
  published_at: string;
  checked_at: string;
  saved_resource_id: string;
  concept: string;
  study_status: StudyStatus;
  source_key: ResourceSource;
  course_id: string;
  course_title: string;
  chapter_title: string;
  chapter_count: number;
  access_note: string;
}

export interface LibraryTopic {
  topic_id: string;
  title: string;
  description: string;
}

export interface LearningUnit {
  unit_id: string;
  topic_id: string;
  title: string;
  summary: string;
  level: string;
  prerequisites: string[];
  outcomes: string[];
  resource_ids: string[];
  evidence: string;
}

export interface UnitDetail {
  unit: LearningUnit;
  prerequisites: LearningUnit[];
  resources: LibraryEntry[];
  lessons: Array<{ resource_id: string; content: string }>;
}

export interface LibraryOverview {
  topics: LibraryTopic[];
  units: LearningUnit[];
  catalog: LibraryEntry[];
  items: LibraryEntry[];
  total: number;
  degraded: string[];
}

export interface CatalogDetail {
  resource: LibraryEntry;
  units: LearningUnit[];
  content: string;
}

export type ResourceInputKind = "blog" | "oer" | "external_video" | "official_doc" | "reading" | "doc" | "quiz" | "code";
export interface CreateLibraryResource {
  type: ResourceInputKind;
  title: string;
  summary: string;
  author: string;
  language: string;
  tags: string[];
  href: string;
  content: string;
  estimated_minutes: number | null;
  source_published_at?: string | null;
  course_id?: string;
  course_title?: string;
  chapter_title?: string;
  chapter_count?: number;
  access_note?: string;
}

export interface ResourceSaved { resource_id: string; duplicate: boolean }
interface ApiError { detail?: string | Array<{ msg: string }> }

async function libraryRequest<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  const response = await authFetch(`${API_BASE}/library${path}`, token, {
    cache: "no-store", ...init, headers,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as ApiError;
    const detail = typeof problem.detail === "string" ? problem.detail : problem.detail?.map((item) => item.msg).join("；");
    throw new Error((detail && detail !== "Not Found" ? detail : "") || (response.status === 404 ? "资源库接口尚未就绪，更新后端后请重试。" : "资料读取或保存失败，请稍后重试。"));
  }
  return response.json() as Promise<T>;
}

const CURRICULUM_RESPONSE_ERROR = "资源库接口数据不完整，可能是前后端版本不一致。请通过 scripts/ 下的项目脚本重启后端，再点击“重新读取”或刷新页面。";

function assertLearningUnits(units: LearningUnit[]): void {
  if (!Array.isArray(units) || units.some((unit) => !unit
    || !Array.isArray(unit.prerequisites)
    || !Array.isArray(unit.outcomes)
    || !Array.isArray(unit.resource_ids))) {
    throw new Error(CURRICULUM_RESPONSE_ERROR);
  }
}

export async function getLibrary(token: string, signal?: AbortSignal): Promise<LibraryOverview> {
  const result = await libraryRequest<LibraryOverview>(token, "", { signal });
  if (!result || !Array.isArray(result.topics) || !Array.isArray(result.catalog)
    || !Array.isArray(result.items) || !Array.isArray(result.degraded)) {
    throw new Error(CURRICULUM_RESPONSE_ERROR);
  }
  assertLearningUnits(result.units);
  return result;
}

export async function getCatalogDetail(token: string, id: string, signal?: AbortSignal): Promise<CatalogDetail> {
  const result = await libraryRequest<CatalogDetail>(token, `/catalog/${encodeURIComponent(id)}`, { signal });
  if (!result || !result.resource || typeof result.content !== "string") {
    throw new Error(CURRICULUM_RESPONSE_ERROR);
  }
  assertLearningUnits(result.units);
  return result;
}

export async function getUnitDetail(token: string, id: string, signal?: AbortSignal): Promise<UnitDetail> {
  const result = await libraryRequest<UnitDetail>(token, `/units/${encodeURIComponent(id)}`, { signal });
  if (!result || !Array.isArray(result.resources) || !Array.isArray(result.lessons)) {
    throw new Error(CURRICULUM_RESPONSE_ERROR);
  }
  assertLearningUnits([result.unit]);
  assertLearningUnits(result.prerequisites);
  return result;
}

export function saveLibraryResource(token: string, input: { catalog_id: string } | CreateLibraryResource): Promise<ResourceSaved> {
  return libraryRequest(token, "/resources", { method: "POST", body: JSON.stringify(input) });
}

export function saveResourceNote(token: string, id: string, note: string): Promise<{ saved: boolean }> {
  return libraryRequest(token, `/resources/${encodeURIComponent(id)}/note`, {
    method: "PUT", body: JSON.stringify({ note }),
  });
}
